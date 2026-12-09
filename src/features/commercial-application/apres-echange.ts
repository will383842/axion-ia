// L'E-MAIL « APRÈS NOTRE ÉCHANGE » — le moteur serveur (chantier e-mail après l'échange, 2026-12-08).
//
// Partagé par les deux actions de la console (`apres-echange-actions.ts`) :
//   · l'APERÇU, qui prépare l'e-mail EXACT sans rien déposer ni écrire ;
//   · l'ENVOI, qui met en file ce que l'aperçu a montré.
// Les deux passent par `preparerApresEchange` : ce que Williams a vu est, au caractère près, ce
// qui part (même destinataire, même charge, mêmes pièces).
//
// L'envoi est À LA MAIN, depuis la fiche d'un candidat apporteur, quel que soit son statut. Si
// Williams envoie directement le contrat, il n'envoie pas cet e-mail : deux circuits distincts.
// Aucun contrat n'est jamais envoyé ici ; le clic du candidat prévient seulement Williams.
//
// ── Un seul envoi par PERSONNE ────────────────────────────────────────────
//   1. le journal des envois (`pending` / `sent`) et la corbeille de validation (`a_valider`),
//      lus sur TOUTES les lignes de la personne (même empreinte d'adresse) ;
//   2. un identifiant de job DÉTERMINISTE (gabarit + empreinte) : deux clics simultanés ne posent
//      qu'UN job, BullMQ ignore un identifiant qui existe déjà.
//
// 🔴 `enqueueEmail` NE LÈVE PAS : elle rend `{ enqueued }`. Une adresse retenue (opposition,
// rebond dur) n'est PAS un envoi — l'écran doit le dire.
//
// Ce module n'est PAS `"use server"` : de la logique appelée par des actions.

import * as Sentry from "@sentry/nextjs";

import { prisma } from "@/lib/prisma";
import { decryptPii } from "@/lib/pii-crypto";
import { ERASED_PLACEHOLDER } from "@/lib/rgpd-erase";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { estApporteur } from "@/lib/commercial-application/est-apporteur";
import { GABARIT_APRES_ECHANGE } from "@/lib/commercial-application/relance-apres-echange";
import { enqueueEmail, retirerJobEmailEchoue } from "@/server/queue/queues";
import { verdictAvantEnvoi } from "@/server/email/verdict-envoi";
import { lireInterdiction } from "@/server/calendly/emails-bloques";
import {
  dernierEnvoiIssue,
  lignesDeLaPersonne,
} from "@/features/admin-rendezvous/issue-apporteur-envoi";
import type { PieceJointe } from "@/features/apporteurs-reseau/documents-joints";

import { MOT_PERSONNEL_MAX } from "@/features/admin-rendezvous/issue-echange";

import { piecesApresEchange } from "./apres-echange-pieces";
import { lienDemandeContrat } from "./jeton-demande-contrat";

export { GABARIT_APRES_ECHANGE };

/** Mot personnel : même borne que l'issue de l'échange (`MOT_PERSONNEL_MAX`). */
export const MOT_PERSONNEL_MAX_APRES_ECHANGE = MOT_PERSONNEL_MAX;

/** « 08/12 », heure de Paris. */
export function jourMoisNumeriqueParis(d: Date): string {
  return d.toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    timeZone: "Europe/Paris",
  });
}

export type PreparationApresEchange =
  | { ok: false; message: string }
  | {
      ok: true;
      fiche: { id: string; contactEmailHash: string | null };
      envoi: {
        gabarit: typeof GABARIT_APRES_ECHANGE;
        destinataire: string;
        locale: "fr";
        payload: Record<string, unknown>;
        attachments: PieceJointe[];
      };
      /** Avertissement NON bloquant (aucun échange passé enregistré…). */
      avertissement: string | null;
      /** Pièces qui manquent (omises, l'e-mail part sans elles), en clair pour la console. */
      manques: string[];
    };

const refus = (message: string): { ok: false; message: string } => ({ ok: false, message });

const MESSAGE_RETENU: Record<string, string> = {
  oppose: "Cette personne s'est opposée à recevoir nos messages : rien ne part.",
  rebond_dur: "Cette adresse a rebondi (adresse invalide) : rien ne part.",
  ecarte_effacement: "Cette personne a demandé l'effacement de ses données : rien ne part.",
  desabonne: "Cette adresse est désabonnée : rien ne part.",
};

export async function preparerApresEchange(input: {
  submissionId: string;
  motPersonnel?: string | null;
  /** `true` à l'envoi réel : les PDF fabriqués sont déposés sur R2. L'aperçu ne dépose rien. */
  pourEnvoi: boolean;
  maintenant?: Date;
}): Promise<PreparationApresEchange> {
  const maintenant = input.maintenant ?? new Date();
  const ligne = await prisma.submission.findUnique({
    where: { id: input.submissionId },
    select: {
      id: true,
      locale: true,
      contactName: true,
      contactEmail: true,
      contactEmailHash: true,
      status: true,
      archivedAt: true,
      deletedAt: true,
      details: true,
    },
  });
  if (!ligne || ligne.deletedAt) return refus("Fiche introuvable ou dans la corbeille.");

  let email: string | null = null;
  let nom: string | null = null;
  try {
    email = decryptPii(ligne.contactEmail);
    nom = decryptPii(ligne.contactName);
  } catch (err) {
    Sentry.captureException(err, { tags: { action: "apres-echange", step: "pii" } });
  }
  if (
    !email ||
    nom === ERASED_PLACEHOLDER ||
    email.trim().toLowerCase().endsWith("@erased.local")
  ) {
    return refus(
      "La fiche a été effacée ou son adresse est illisible : aucun e-mail ne peut partir.",
    );
  }
  if (!estApporteur(ligne.details)) {
    return refus("Cette fiche n'est pas celle d'un candidat apporteur.");
  }
  if (ligne.status === "archived" || ligne.archivedAt !== null) {
    return refus(
      "Fiche archivée : désarchivez-la d'abord (« Remettre en cours »), puis envoyez l'e-mail.",
    );
  }

  // Un dossier d'apporteur existe (par la fiche ou par l'adresse) : le contrat est déjà parti ou le
  // dossier est ouvert. Les deux circuits ne se mélangent pas.
  const empreinte = ligne.contactEmailHash ?? hashEmailForLookup(email.trim());
  const dossier = await prisma.apporteurReseau.findFirst({
    where: {
      OR: [{ submissionId: ligne.id }, ...(empreinte ? [{ emailHash: empreinte }] : [])],
    },
    select: { id: true },
  });
  if (dossier) return refus("Le contrat est déjà parti ou le dossier est ouvert : rien à envoyer.");

  const details = (ligne.details ?? {}) as Record<string, unknown>;
  const demande = details["contratDemande"] as { le?: unknown } | undefined;
  if (demande && typeof demande === "object") {
    return refus(
      "Cette personne a déjà demandé son contrat : envoyez-le depuis Candidats apporteurs › Contrat à envoyer.",
    );
  }

  const lignes = await lignesDeLaPersonne({
    id: ligne.id,
    contactEmailHash: ligne.contactEmailHash,
    details: ligne.details,
  });
  const deja = await dernierEnvoiIssue(GABARIT_APRES_ECHANGE, lignes);
  if (deja) {
    return refus(
      `Déjà envoyé le ${jourMoisNumeriqueParis(deja)} (ou en attente de validation) : il ne sera pas renvoyé.`,
    );
  }

  const verdict = await verdictAvantEnvoi(email.trim(), {
    template: GABARIT_APRES_ECHANGE,
    marketing: false,
    sollicitation: true,
  });
  if (verdict.retenu) {
    return refus(MESSAGE_RETENU[verdict.motif] ?? "Cette adresse est retenue : rien ne part.");
  }
  const interdiction = await lireInterdiction(email.trim());
  if (interdiction.interdit) {
    return refus("Cette adresse est interdite de réservation : aucun e-mail ne part.");
  }

  // Le lien du bouton : sans lien signé, l'e-mail n'aurait pas d'objet (pas de bouton).
  const demandeUrl = lienDemandeContrat(ligne.id, maintenant);
  if (!demandeUrl) {
    return refus(
      "Le lien du bouton n'a pas pu être signé (secret d'authentification absent) : aucun e-mail ne part.",
    );
  }

  // Avertissement non bloquant : l'e-mail s'adresse à quelqu'un avec qui on a échangé.
  let avertissement: string | null = null;
  try {
    const passe = await prisma.calendlyEvent.findFirst({
      where: { linkedSubmissionId: { in: lignes }, startTime: { lte: maintenant } },
      select: { id: true },
    });
    if (!passe) {
      avertissement =
        "Aucun échange passé n'est enregistré pour cette personne : vérifiez qu'elle est bien celle à qui écrire.";
    }
  } catch (err) {
    Sentry.captureException(err, { tags: { action: "apres-echange", step: "echange-passe" } });
  }

  const pieces = await piecesApresEchange({ pourEnvoi: input.pourEnvoi, maintenant });
  const mot = (input.motPersonnel ?? "").trim().slice(0, MOT_PERSONNEL_MAX_APRES_ECHANGE);
  return {
    ok: true,
    fiche: { id: ligne.id, contactEmailHash: ligne.contactEmailHash },
    envoi: {
      gabarit: GABARIT_APRES_ECHANGE,
      destinataire: email.trim(),
      // Les textes de cet e-mail sont français : jamais de pied de page anglais sous un corps français.
      locale: "fr",
      payload: {
        contactName: nom ?? "",
        demandeUrl,
        piecesJointes: pieces.ids,
        ...(mot ? { motPersonnel: mot } : {}),
      },
      attachments: pieces.attachments,
    },
    avertissement,
    manques: pieces.manques,
  };
}

export type ResultatEnvoiApresEchange =
  | { statut: "envoye" }
  | { statut: "en-validation" }
  | { statut: "retenu" }
  | { statut: "file-indisponible" };

/** Identifiant du job : un par PERSONNE. L'empreinte, jamais l'adresse ; aucun « : » (BullMQ). */
export function jobIdApresEchange(fiche: { id: string; contactEmailHash: string | null }): string {
  const cle = fiche.contactEmailHash ?? `id-${fiche.id}`;
  return `${GABARIT_APRES_ECHANGE}-${cle}`.replace(/:/g, "-");
}

/** Met l'e-mail préparé en file. Ne lève pas. */
export async function envoyerApresEchange(
  prep: Extract<PreparationApresEchange, { ok: true }>,
): Promise<ResultatEnvoiApresEchange> {
  try {
    // Un job ÉCHOUÉ (gardé 30 jours) ferait ignorer ce ré-envoi alors que la console afficherait
    // « parti » : on le retire avant de ré-ajouter (l'aperçu a déjà refusé tout envoi réussi).
    await retirerJobEmailEchoue(jobIdApresEchange(prep.fiche));
    const r = await enqueueEmail(
      "apporteur-apres-echange",
      prep.envoi.destinataire,
      prep.envoi.locale,
      prep.envoi.payload,
      {
        entityType: "Submission",
        entityId: prep.fiche.id,
        jobId: jobIdApresEchange(prep.fiche),
        ...(prep.envoi.attachments.length > 0 ? { attachments: prep.envoi.attachments } : {}),
      },
    );
    if (r.garePourValidation) return { statut: "en-validation" };
    if (r.enqueued) return { statut: "envoye" };
    return r.retenu ? { statut: "retenu" } : { statut: "file-indisponible" };
  } catch (err) {
    Sentry.captureException(err, { tags: { action: "apres-echange", step: "envoi" } });
    return { statut: "file-indisponible" };
  }
}
