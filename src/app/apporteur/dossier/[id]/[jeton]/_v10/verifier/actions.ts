/**
 * « Vérifier une entreprise » (V3-03) : lien contrôlé, deux plafonds (par apporteur, puis par
 * entreprise) sur 24 h, puis la
 * réponse dans l'adresse (`?verification=`) et un cookie d'une minute qui rappelle le numéro. Aucun
 * SIRET dans l'adresse ni dans les journaux, aucun historique : les seuls compteurs sont ceux des plafonds (Redis, 24 h ;
 * l'entreprise n'y figure que par une empreinte). Chaque réponse est enregistrée AVANT d'être donnée
 * (contrat, article 3.5) ; écriture en échec : « indisponible ».
 *
 * ⚠️ Module `"use server"` : il n'exporte QUE des fonctions asynchrones.
 */

"use server";

import { createHmac } from "node:crypto";

import * as Sentry from "@sentry/nextjs";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";

import { espaceV10Pour } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { lireDossierParLien } from "@/features/apporteurs-reseau/donnees";
import { refusActeEnEmprunt } from "@/features/apporteurs-reseau/emprunt/garde-acte";
import {
  PLAFOND_PAR_ENTREPRISE_PAR_JOUR,
  plafondVerifications,
  verifierActif,
} from "@/features/apporteurs-reseau/interrupteur-verifier";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature";
import {
  aDureeFixe,
  DUREE_REPONSE_MS,
  verifierDisponibilite,
} from "@/features/apporteurs-reseau/verifier-disponibilite";
import { enregistrerVerification } from "@/features/apporteurs-reseau/verifications-enregistrees";
import { siretValide } from "@/features/apporteurs-reseau/etablissement-presentation";
import { checkRateLimit } from "@/lib/rate-limit";
import { secretEmpreinte } from "@/lib/security/empreinte-secret";

import { COOKIE_VERIFICATION, COOKIE_VERIFICATION_SECONDES } from "../entreprises/textes-verifier";

const champ = (fd: FormData, nom: string) => {
  const v = fd.get(nom);
  return typeof v === "string" ? v.slice(0, 100) : "";
};

/** Empreinte du SIREN pour la clé du compteur : le numéro n'entre jamais dans Redis. */
const empreinteEntreprise = (siren: string) =>
  createHmac("sha256", secretEmpreinte() ?? "dev-sans-secret")
    .update(`apporteur-verifier-entreprise|${siren}`)
    .digest("hex");

/** Compte une vérification. Compteur aveugle (Redis en panne) : refus, rien ne s'ouvre jamais. */
async function refusPlafond(cle: string, limit: number) {
  const debit = await checkRateLimit(cle, { limit, windowSec: 86_400, surPanne: "refuser" });
  if (debit.allowed) return null;
  return debit.panne ? "indisponible" : "plafond";
}

export async function verifierEntrepriseAction(fd: FormData): Promise<void> {
  if (!verifierActif()) notFound();
  const jeton = champ(fd, "jeton");
  const dossier = await lireDossierParLien(champ(fd, "id"), jeton);
  if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe") notFound();
  if (!espaceV10Pour(dossier.id)) notFound();
  const siret = champ(fd, "siret").replace(/\s+/g, "");

  const reponse = await aDureeFixe(DUREE_REPONSE_MS, async () => {
    try {
      // La vérification est un acte de l'apporteur, comme la déclaration.
      if (await refusActeEnEmprunt(dossier.id, jeton, "declaration_entreprise")) return "emprunt";
      if (!siretValide(siret)) return "siret";
      const cle = `apporteur-verifier:${dossier.id}`;
      const refus =
        (await refusPlafond(cle, plafondVerifications())) ??
        // Par entreprise : essayer ses établissements un à un ne doit pas en dire la cause.
        (await refusPlafond(
          `${cle}:${empreinteEntreprise(siret.slice(0, 9))}`,
          PLAFOND_PAR_ENTREPRISE_PAR_JOUR,
        ));
      if (refus) return refus;
      const trouvee = await verifierDisponibilite(dossier.id, siret);
      if (!trouvee) return "indisponible";
      await enregistrerVerification(dossier.id, siret, trouvee);
      return trouvee;
    } catch (e) {
      const nom = e instanceof Error ? e.name : "inconnue";
      Sentry.captureException(new Error(`apporteur-verifier : échec (${nom})`), {
        tags: { service: "apporteur-verifier" },
      });
      return "indisponible";
    }
  });

  // Rappel du numéro vérifié, hors de l'adresse : court, `httpOnly`, borné à cette page. Posé pour
  // TOUTES les réponses (même forme) ; le numéro n'y figure que s'il y a eu une réponse sur lui.
  const page = `/apporteur/dossier/${dossier.id}/${jeton}/entreprises`;
  const avecNumero = ["disponible", "non_disponible", "deja_a_vous"].includes(reponse);
  (await cookies()).set(COOKIE_VERIFICATION, avecNumero ? `${reponse}:${siret}` : reponse, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: page,
    maxAge: COOKIE_VERIFICATION_SECONDES,
  });

  redirect(`${page}?verification=${reponse}#verifier-reponse`);
}
