"use server";

// « Retrouver mon espace » (décision de Will, 2026-10-09) : l'apporteur tape son adresse e-mail
// et, SI une fiche du réseau la porte, il reçoit le lien de son espace (« apporteur-lien-espace »).
//
// Modèle : la demande de lien de l'espace formateur (`server/actions/formateur/auth.actions.ts`).
//   · Réponse TOUJOURS la même, que l'adresse soit connue ou non : la page ne dit jamais qui fait
//     partie du réseau (anti-énumération) ;
//   · limite par IP et par adresse, et on REFUSE si la limite est indisponible (envoi d'e-mail) ;
//   · rien pour un dossier refusé ou résilié (le lien mènerait à une page neutre) ;
//   · une fiche RETIRÉE reçoit son lien : son espace reste ouvert au dépôt des attestations.

import { facturesAGarder } from "@/features/apporteurs-reseau/espace-solde";
import { argentEnJeu, retraitDe } from "@/features/apporteurs-reseau/retrait";
import { z } from "zod";

import { envoyer } from "@/features/apporteurs-reseau/envois";
import {
  lienConcerne,
  lienExpire,
  origineEnBase,
} from "@/features/apporteurs-reseau/expiration-lien";
import { oppositionSansRetourActive } from "@/features/apporteurs-reseau/changement-email-blocages";
import {
  alerterDemandeLienRefusee,
  alerterLienBloqueParContestation,
  renouvelerLienExpire,
} from "@/features/apporteurs-reseau/renouvellement-lien";
import { noterConnexionDeLaRequete } from "@/features/apporteurs-reseau/journal-connexions-requete";
import { urlDossier } from "@/features/apporteurs-reseau/jeton";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";
import { getClientIp } from "@/lib/client-ip";
import { decryptPii } from "@/lib/pii-crypto";
import { lirePii } from "@/lib/pii-lisible";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { hashEmailForLookup } from "@/lib/security/email-hash";

import { MESSAGE_RETROUVER, type EtatRetrouver } from "./messages";

const adresse = z.string().trim().toLowerCase().email().max(254);

// Adresse enregistrée, déchiffrée — ou null si elle est illisible. Jamais d'exception : une
// fiche au chiffré corrompu ne doit pas répondre autrement qu'une adresse inconnue
// (anti-énumération), et le placeholder « clé absente » n'est pas une adresse.
function adresseEnregistree(chiffre: string): string | null {
  try {
    const lu = adresse.safeParse(decryptPii(chiffre));
    return lu.success ? lu.data : null;
  } catch {
    return null;
  }
}

export async function demanderLienEspace(
  _prec: EtatRetrouver | undefined,
  formData: FormData,
): Promise<EtatRetrouver> {
  // Champ piège invisible : un robot le remplit, une personne jamais.
  if (String(formData.get("site") ?? "").trim() !== "") {
    return { envoye: true, message: MESSAGE_RETROUVER };
  }
  const lu = adresse.safeParse(formData.get("email"));
  if (!lu.success) return { envoye: false, message: "Cette adresse e-mail ne semble pas valide." };
  const email = lu.data;
  const empreinte = hashEmailForLookup(email);
  if (!empreinte) return { envoye: false, message: "Cette adresse e-mail ne semble pas valide." };

  const ip = await getClientIp();
  const parIp = await checkRateLimit(`apporteur:lien-espace:ip:${ip}`, {
    limit: 10,
    windowSec: 900,
    surPanne: "refuser",
  });
  const parAdresse = await checkRateLimit(`apporteur:lien-espace:email:${empreinte}`, {
    limit: 5,
    windowSec: 900,
    surPanne: "refuser",
  });
  if (!parIp.allowed || !parAdresse.allowed) return { envoye: true, message: MESSAGE_RETROUVER };

  const fiche = await prisma.apporteurReseau.findUnique({
    where: { emailHash: empreinte },
    select: {
      id: true,
      prenom: true,
      statut: true,
      versionLien: true,
      email: true,
      signeParApporteurAt: true,
      submissionId: true,
      creeAt: true,
    },
  });
  // B1 bis (lot L1b) : un résilié dont de l'argent est encore en jeu retrouve son espace
  // (mode restreint) ; sans argent, rien.
  if (
    fiche &&
    (etatDeLaPage(fiche.statut) !== "neutre" ||
      (fiche.statut === "resilie" &&
        ((await argentEnJeu(fiche.id)) ||
          // Tout versé, nouvel espace : la page des factures (jamais pour une fiche retirée).
          ((await facturesAGarder(fiche.id)) && !(await retraitDe(fiche.id))))))
  ) {
    // Contestation « sans retour » active : l'adresse de la fiche peut être aux mains d'un tiers. Aucun lien ne part
    // (ni lien d'accès, ni renouvellement d'un lien expiré) tant que la console n'a pas vérifié l'adresse. La
    // réponse reste la même (anti-énumération) ; seule l'équipe est prévenue.
    if (await oppositionSansRetourActive(fiche.id)) {
      await alerterLienBloqueParContestation(fiche.id);
      return { envoye: true, message: MESSAGE_RETROUVER };
    }
    // Lien du dossier EXPIRÉ (30 jours, contrat non signé) : un lien mort ne servirait à rien, on
    // en renouvelle un (mêmes limites par dossier que la page « lien expiré »). Réponse inchangée.
    if (lienConcerne(fiche)) {
      const origine = await origineEnBase(fiche.id, fiche.submissionId);
      if (lienExpire(origine, fiche.creeAt, new Date())) {
        const parDix = await checkRateLimit(`apporteur:lien-expire:10min:${fiche.id}`, {
          limit: 1,
          windowSec: 600,
          surPanne: "refuser",
        });
        // Le quota du jour n'est consommé que si le quota des 10 min a laissé passer.
        const parJour = parDix.allowed
          ? await checkRateLimit(`apporteur:lien-expire:jour:${fiche.id}`, {
              limit: 3,
              windowSec: 86_400,
              surPanne: "refuser",
            })
          : null;
        if (parDix.allowed && parJour?.allowed) {
          await renouvelerLienExpire(fiche.id, fiche.versionLien);
        } else {
          await alerterDemandeLienRefusee(fiche.id);
        }
        return { envoye: true, message: MESSAGE_RETROUVER };
      }
    }
    const lien = urlDossier(fiche.id, fiche.versionLien);
    // Relecture sécurité (a1) : l'envoi part à l'adresse ENREGISTRÉE sur la fiche, jamais à
    // celle tapée dans le formulaire (même empreinte ne vaut pas même adresse).
    const enregistree = adresseEnregistree(fiche.email);
    if (lien && enregistree) {
      const resultat = await envoyer({
        gabarit: "apporteur-lien-espace",
        destinataire: enregistree,
        payload: { prenom: lirePii(fiche.prenom) ?? "", lien },
        entityType: "ApporteurReseau",
        entityId: fiche.id,
      });
      // Noté SEULEMENT quand un lien est réellement parti. La réponse à la personne ne change pas
      // (anti-énumération) ; `noterConnexionDeLaRequete` ne lève jamais.
      if (resultat === "envoye") {
        await noterConnexionDeLaRequete(fiche.id, "lien_demande", fiche.versionLien);
      }
    }
  }
  return { envoye: true, message: MESSAGE_RETROUVER };
}
