/**
 * DEMANDE D'AIDE depuis l'espace de l'apporteur (`/apporteur/dossier/<id>/<jeton>/aide`).
 *
 * Même garde que les actions sœurs de l'espace : limite de débit par IP HACHÉE, puis dossier
 * relu PAR SON LIEN (`lireDossierParLien` : jeton HMAC, version du lien, temps constant). Un
 * jeton faux ou révoqué, un dossier refusé ou résilié rendent le même refus.
 *
 * L'équipe est prévenue par le gabarit d'alerte interne EXISTANT (`qualiopi-alerte-interne`,
 * modèle : `alerte-vigilance.ts`), avec le lien vers la fiche console. AUCUN e-mail ne part à
 * l'apporteur, la demande est aussi enregistrée sur la fiche
 * (`messages-recus.ts`, texte assaini et chiffré) en plus de la trace du journal des e-mails.
 *
 * 🔴 Le texte libre est une donnée NON FIABLE : il n'est jamais interprété (le gabarit le rend
 * comme du texte, échappé), jamais écrit dans un journal ni dans Sentry, jamais placé dans le
 * titre de l'alerte (donc jamais dans l'objet de l'e-mail). Ce qui ressemble à un IBAN en est
 * retiré avant l'envoi.
 *
 * ⚠️ Module `"use server"` : il n'exporte QUE des fonctions asynchrones (textes et types dans
 * `demande-aide-textes.ts`).
 */

"use server";

import * as Sentry from "@sentry/nextjs";
import { z } from "zod";

import { getClientIp } from "@/lib/client-ip";
import { destinataireAlertesInternes } from "@/lib/destinataires-internes";
import { ibanValide } from "@/lib/iban";
import { SITE_URL } from "@/lib/site-url";
import { adminPath } from "@/lib/admin-path";
import { checkRateLimit } from "@/lib/rate-limit";
import { hashIp } from "@/lib/security/ip-hash";
import { enqueueEmail } from "@/server/queue/queues";

import {
  MESSAGE_AIDE_MAX,
  MESSAGE_AIDE_MIN,
  SUJETS_AIDE,
  TEXTES_AIDE,
  type EtatDemandeAide,
  type SujetAide,
} from "./demande-aide-textes";
import { lireDossierParLien } from "./donnees";
import { signalerErreurReseau } from "./signaler";
import { enregistrerDemandeAide } from "./messages-recus";
import { alerterDemandeAide } from "./alerte-telegram";
import { retoursActifs } from "./interrupteur-retours";
import { creerRetour } from "./retours/creer";
import { etatDeLaPage } from "./signature-regles";

const CLES_SUJET = SUJETS_AIDE.map((s) => s.cle) as [SujetAide, ...SujetAide[]];

const saisieValide = z.object({
  sujet: z.enum(CLES_SUJET),
  message: z.string().min(MESSAGE_AIDE_MIN).max(MESSAGE_AIDE_MAX),
});

const RETRAIT = "[coordonnées bancaires retirées]";

/** Début d'un IBAN : code pays, puis deux chiffres (séparateurs tolérés entre eux). */
const DEBUT_IBAN = /\b[A-Za-z]{2}[\s.-]*\d{2}/g;
/** RIB français : 5 + 5 + 11 + 2 caractères, groupés ou non. */
const FORME_RIB =
  /(?<![\dA-Za-z])\d{5}[\s.-]?\d{5}[\s.-]?[\dA-Za-z]{11}[\s.-]?\d{2}(?![\dA-Za-z])/g;

/**
 * Retire les IBAN VALIDES (clé de contrôle, pays SEPA) : une référence de devis ou de facture
 * qui ressemble à un IBAN reste intacte, avec les mots qui la suivent.
 */
function retirerIban(texte: string): string {
  let sortie = "";
  let curseur = 0;
  DEBUT_IBAN.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = DEBUT_IBAN.exec(texte)) !== null) {
    const debut = m.index;
    const fins: number[] = []; // position (exclue) de chaque caractère alphanumérique
    const brut: string[] = [];
    for (let i = debut; i < texte.length && brut.length < 34; i++) {
      const c = texte[i]!;
      if (/[A-Za-z0-9]/.test(c)) {
        brut.push(c);
        fins.push(i + 1);
      } else if (!/[\s.-]/.test(c)) break;
    }
    for (let n = brut.length; n >= 15; n--) {
      if (ibanValide(brut.slice(0, n).join(""))) {
        sortie += texte.slice(curseur, debut) + RETRAIT;
        curseur = fins[n - 1]!;
        DEBUT_IBAN.lastIndex = curseur;
        break;
      }
    }
  }
  return sortie + texte.slice(curseur);
}

/** Une seule ligne, sans caractère de contrôle, sans coordonnées bancaires. */
function assainir(texte: string): string {
  return retirerIban(texte.replace(/[\u0000-\u001f\u007f]+/g, " "))
    .replace(FORME_RIB, RETRAIT)
    .replace(/\s+/g, " ")
    .trim();
}

const lien = (v: string) => (typeof v === "string" ? v.slice(0, 100) : "");
const champ = (fd: FormData, nom: string, max: number) => {
  const v = fd.get(nom);
  // CRLF → LF : le navigateur compte un retour à la ligne pour 1 caractère (`maxLength`).
  return typeof v === "string" ? v.replace(/\r\n?/g, "\n").trim().slice(0, max) : "";
};

async function ipHachee(): Promise<string> {
  try {
    return hashIp(await getClientIp()) ?? "sans-ip";
  } catch {
    return "sans-ip"; // sel absent : jamais d'IP en clair
  }
}

export async function envoyerDemandeAide(
  id: string,
  jeton: string,
  _prec: EtatDemandeAide | undefined,
  fd: FormData,
): Promise<EtatDemandeAide> {
  // +1 : un message trop long reste trop long après la coupe, et le refus le dit.
  const saisie = {
    sujet: champ(fd, "sujet", 40),
    message: champ(fd, "message", MESSAGE_AIDE_MAX + 1),
  };

  // 1. Débit par connexion, AVANT toute lecture du dossier (essais de liens).
  const parIp = await checkRateLimit(`apporteur:aide:ip:${await ipHachee()}`, {
    limit: 20,
    windowSec: 900,
    surPanne: "refuser",
  });
  // Compteur aveugle (Redis injoignable) : ce n'est pas un reproche à faire à la personne.
  if (parIp.panne) return { ok: false, message: TEXTES_AIDE.echec, saisie };
  if (!parIp.allowed) return { ok: false, message: TEXTES_AIDE.tropDEssais, saisie };

  // 2. Le lien, revérifié côté serveur. Refusé ou résilié : même refus qu'un lien faux, sauf en
  // mode restreint (de l'argent reste en jeu) : la personne doit pouvoir poser sa question.
  const dossier = await lireDossierParLien(lien(id), lien(jeton));
  if (!dossier || (!dossier.restreint && etatDeLaPage(dossier.statut) === "neutre")) {
    return { ok: false, message: TEXTES_AIDE.lienInvalide, saisie };
  }

  // 3. La saisie.
  const lu = saisieValide.safeParse(saisie);
  if (!lu.success) {
    const surSujet = lu.error.issues.some((i) => i.path[0] === "sujet");
    if (surSujet) return { ok: false, champ: "sujet", message: TEXTES_AIDE.sujetManquant, saisie };
    const trop = saisie.message.length > MESSAGE_AIDE_MAX;
    return {
      ok: false,
      champ: "message",
      message: trop ? TEXTES_AIDE.messageLong : TEXTES_AIDE.messageCourt,
      saisie,
    };
  }

  // 4. Limite par dossier : l'envoi part en e-mail, on refuse si le compteur est aveugle.
  const parDossier = await checkRateLimit(`apporteur:aide:dossier:${dossier.id}`, {
    limit: 5,
    windowSec: 3600,
    surPanne: "refuser",
  });
  if (parDossier.panne) return { ok: false, message: TEXTES_AIDE.echec, saisie };
  if (!parDossier.allowed) return { ok: false, message: TEXTES_AIDE.tropDEnvois, saisie };

  // 5. L'alerte interne. Seuls le nom, le sujet et le message partent : aucune autre donnée
  //    du dossier (ni IBAN, ni adresse, ni pièce).
  const nom = [dossier.prenom, dossier.nom].filter(Boolean).join(" ").trim();
  const sujet = SUJETS_AIDE.find((s) => s.cle === lu.data.sujet)!.libelle;
  try {
    const r = await enqueueEmail(
      "qualiopi-alerte-interne",
      destinataireAlertesInternes(),
      "fr",
      {
        niveau: "important",
        code: "apporteur_demande_aide",
        titre: `Demande d'aide : ${nom || "un apporteur"}`,
        message: `${nom || "Un apporteur"} demande de l'aide depuis son espace. Sujet : ${sujet}. Répondez-lui par e-mail, à l'adresse de sa fiche. Son message : « ${assainir(lu.data.message)} »`,
        cibleType: "ApporteurReseau",
        cibleId: dossier.id,
        createdAt: new Date().toLocaleDateString("fr-FR"),
        rubrique: "apporteurs",
        chemin: `apporteurs/${dossier.id}?onglet=echanges`,
      },
      { entityType: "ApporteurReseau", entityId: dossier.id },
    );
    // « Garée pour validation » : le message est enregistré et sera lu, il n'est pas perdu.
    if (r.enqueued !== true && r.garePourValidation !== true)
      return { ok: false, message: TEXTES_AIDE.echec, saisie };
  } catch (e) {
    // Contexte MINIMAL : le nom de l'erreur seul, jamais son message ni une valeur saisie.
    const nomErreur = e instanceof Error ? e.name : "inconnue";
    Sentry.captureException(new Error(`apporteur-aide : échec de l'alerte (${nomErreur})`), {
      tags: { service: "apporteur-aide", etape: "alerte-interne" },
    });
    return { ok: false, message: TEXTES_AIDE.echec, saisie };
  }
  // 6. La trace sur la fiche (bloc « Messages reçus ») : en plus de l'alerte, qui reste inchangée.
  //    Best-effort : la demande est déjà transmise, un échec ici ne la fait pas refuser.
  const tracee = await enregistrerDemandeAide({
    apporteurId: dossier.id,
    sujet,
    message: assainir(lu.data.message),
  });
  // La demande est transmise, mais sans trace sur la fiche elle échappe à « À traiter » : on le dit.
  if (!tracee) signalerErreurReseau("apporteur-aide:trace", new Error("demande d'aide non tracée"));
  // 6 bis. Retours (lot 6-E4, éteint) : la demande d'aide ouvre aussi un retour « difficulté » à suivre
  //    en console. Fail-soft : la demande est déjà transmise et enregistrée.
  if (retoursActifs()) {
    try {
      await creerRetour({
        apporteurId: dossier.id,
        type: "difficulte",
        origine: "espace",
        sujet,
        texte: assainir(lu.data.message),
      });
    } catch (e) {
      signalerErreurReseau("apporteur-aide:retour", e);
    }
  }
  // 7. Salon Telegram « 💬 Message apporteur » : sonne, prénom + initiale + sujet + lien console.
  //    Fail-soft : `alerterDemandeAide` ne lève pas ; la garde couvre le calcul du lien.
  try {
    await alerterDemandeAide({
      apporteurId: dossier.id,
      prenom: dossier.prenom,
      nom: dossier.nom,
      sujet,
      lienConsole: `${SITE_URL.replace(/\/+$/, "")}${adminPath("fr", `apporteurs/${dossier.id}?onglet=echanges`)}`,
    });
  } catch {
    // Jamais bloquant : la demande est déjà transmise et enregistrée.
  }
  return { ok: true };
}
