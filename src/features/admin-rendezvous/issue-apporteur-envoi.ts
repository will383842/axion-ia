// L'ISSUE DE L'ÉCHANGE APPORTEUR — la logique serveur (2026-09-28).
//
// Partagée par les deux actions de la console (`issue-apporteur-actions.ts`) :
//   · l'APERÇU, qui rend l'e-mail exact AVANT tout envoi ;
//   · l'ENREGISTREMENT, qui écrit le point et envoie l'e-mail confirmé.
// Les deux passent par `preparerIssueApporteur` : ce que Will a vu dans l'aperçu
// est, au caractère près, ce qui part (même destinataire, même payload).
//
// ── Un seul envoi par issue et par PERSONNE ───────────────────────────────
// Une personne a souvent deux ou trois lignes (premier contact, dossier,
// saisie manuelle), reliées par l'empreinte d'adresse. L'idempotence se lit
// donc sur TOUTES ses lignes, comme l'invitation (`invitation-apporteur.ts`) :
//   1. le journal des envois (`pending` / `sent`) et la corbeille de
//      validation (`a_valider`) — un e-mail déjà parti ou en attente ne repart
//      pas, et l'écran le dit ;
//   2. un identifiant de job DÉTERMINISTE (gabarit + empreinte) : deux clics
//      simultanés qui passeraient tous deux la lecture ne posent qu'UN job —
//      BullMQ ignore un identifiant qui existe déjà.
//
// 🔴 `enqueueEmail` NE LÈVE PAS : elle rend `{ enqueued }`. Une adresse retenue
// (opposition, rebond dur) n'est PAS un envoi — l'écran doit le dire.
//
// Ce module n'est PAS `"use server"` : de la logique appelée par des actions.

import { departPropose } from "@/features/apporteurs-reseau/depart-six-mois";
import * as Sentry from "@sentry/nextjs";
import { lienDossierDejaParti } from "@/features/apporteurs-reseau/etapes-accueil/lien-deja-parti";
import { suiteAccueilActive } from "@/features/apporteurs-reseau/interrupteur-suite-accueil";

import { prisma } from "@/lib/prisma";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { decryptPii } from "@/lib/pii-crypto";
import { ERASED_PLACEHOLDER } from "@/lib/rgpd-erase";
import { enqueueEmail } from "@/server/queue/queues";
import { estAppelApporteur } from "@/server/calendly/appel-apporteur";
import { assurerFicheApporteur } from "@/server/calendly/assurer-fiche-apporteur";
import { lienReservation } from "@/features/commercial-application/relances-invitation-apporteur";
import { ouvrirDossierDepuisCandidature } from "@/features/apporteurs-reseau/donnees";
import { retraitDe } from "@/features/apporteurs-reseau/retrait";
import {
  annexesDeLEnvoiDuLien,
  type PieceJointe,
} from "@/features/apporteurs-reseau/documents-joints";
import { urlDossier, urlDossierExemple } from "@/features/apporteurs-reseau/jeton";
import {
  gabaritDeLIssue,
  jourMoisParis,
  type GabaritIssueApporteur,
  type IssueApporteur,
} from "./issue-apporteur";

/**
 * LECTURE SEULE : la fiche à laquelle ce rendez-vous orphelin se rattacherait (adresse confirmée par
 * Calendly ; la plus récente s'il y en a plusieurs), sinon `null`. N'écrit rien, ne crée rien : c'est ce
 * qu'utilisent l'aperçu et le contrôle « Non retenu ». Ne lève jamais.
 */
export async function trouverFicheDuRendezVous(eventId: string): Promise<string | null> {
  try {
    const r = await assurerFicheApporteur(eventId, {
      source: "issue",
      essai: true,
      creer: false,
      relireCalendly: true,
    });
    return r.etat === "rattache" || r.etat === "deja_rattache" ? r.submissionId : null;
  } catch {
    return null;
  }
}

export interface EvenementIssue {
  id: string;
  startTime: Date | null;
  linkedSubmissionId: string | null;
}

export interface FicheIssue {
  id: string;
  contactEmailHash: string | null;
  details: unknown;
}

/** Ce que l'aperçu montre et ce que l'enregistrement exécute. */
export type PreparationIssue =
  | { ok: false; message: string }
  | {
      ok: true;
      evenement: EvenementIssue;
      /** La fiche candidat rattachée — `null` si le rendez-vous n'en a pas. */
      fiche: FicheIssue | null;
      /** Les identifiants de TOUTES les lignes de la personne. */
      lignes: string[];
      absencesAnterieures: number;
      /** L'e-mail que l'issue fait partir, ou `null` (aucun, ou plus aucun). */
      envoi: {
        gabarit: GabaritIssueApporteur;
        destinataire: string;
        locale: "fr" | "en";
        payload: Record<string, unknown>;
        /** « Retenu » avec dossier à signer : fiche, livret et guide (facultatifs). */
        attachments?: PieceJointe[];
      } | null;
      /** Pourquoi aucun e-mail ne partira, quand l'issue en prévoit un d'ordinaire. */
      sansEmail: string | null;
      /** L'e-mail part SANS lien de dossier (dossier fermé) : à dire dans la console. */
      alerteLien?: string;
      /**
       * « Retenu » déjà parti SANS dossier (personne accueillie avant le 05/10) : la console
       * propose « Ouvrir le dossier et envoyer le lien ».
       */
      proposerDossier?: true;
    };

/** « mardi 22 septembre », heure de Paris — la date dite au candidat absent. */
function dateLongueParis(d: Date): string {
  return d.toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Europe/Paris",
  });
}

/** Les lignes NON supprimées de la personne, par empreinte ; sans empreinte, la fiche seule. */
export async function lignesDeLaPersonne(fiche: FicheIssue): Promise<string[]> {
  if (!fiche.contactEmailHash) return [fiche.id];
  const lignes = await prisma.submission.findMany({
    where: { contactEmailHash: fiche.contactEmailHash, deletedAt: null },
    select: { id: true },
    take: 20,
  });
  const ids = lignes.map((l) => l.id);
  return ids.includes(fiche.id) ? ids : [fiche.id, ...ids];
}

/**
 * Le dernier envoi de ce gabarit pour ces lignes — parti, en file ou en
 * validation — ou `null`. Les envois annulés, en échec ou rebondis ne comptent
 * pas : ils ne sont pas arrivés. Lève si la base ne répond pas.
 */
export async function dernierEnvoiIssue(
  // Les gabarits de l'issue, et « après notre échange » (même lecture : journal + corbeille).
  gabarit: GabaritIssueApporteur | "apporteur-apres-echange",
  lignes: readonly string[],
): Promise<Date | null> {
  const [journal, corbeille] = await Promise.all([
    prisma.emailLog.findFirst({
      where: {
        template: gabarit,
        entityType: "Submission",
        entityId: { in: [...lignes] },
        status: { in: ["pending", "sent"] },
      },
      select: { createdAt: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.emailOutbox.findFirst({
      where: {
        template: gabarit,
        entityType: "Submission",
        entityId: { in: [...lignes] },
        statut: "a_valider",
      },
      select: { createdAt: true },
      orderBy: { createdAt: "desc" },
    }),
  ]);
  const dates = [journal?.createdAt, corbeille?.createdAt].filter((d): d is Date => !!d);
  if (dates.length === 0) return null;
  return new Date(Math.max(...dates.map((d) => d.getTime())));
}

/**
 * Identifiant du job BullMQ : un par gabarit et par PERSONNE. L'empreinte,
 * jamais l'adresse (une clé Redis se lit dans n'importe quel dump) ; aucun `:`
 * (séparateur BullMQ).
 */
export function jobIdIssue(gabarit: GabaritIssueApporteur, cle: string): string {
  return `${gabarit}-${cle}`.replace(/:/g, "-");
}

/**
 * Pourquoi « Retenu » est refusé pour cette personne, AVANT toute ouverture de dossier
 * (2026-10-07) — ou `null`. Le dossier se retrouve par l'empreinte de l'adresse, comme
 * `ouvrirDossierDepuisCandidature`.
 */
async function refusRetenu(email: string, submissionId?: string): Promise<string | null> {
  const empreinte = hashEmailForLookup(email.trim());
  // Après un changement d'e-mail, l'empreinte de la fiche n'est plus celle de la candidature :
  // la candidature (`submissionId`) est cherchée aussi, et passe d'abord.
  const ou: Array<{ submissionId: string } | { emailHash: string }> = [];
  if (submissionId) ou.push({ submissionId });
  if (empreinte) ou.push({ emailHash: empreinte });
  if (ou.length === 0) return null;
  const trouvees = await prisma.apporteurReseau.findMany({
    where: { OR: ou },
    select: { id: true, statut: true, submissionId: true },
    take: 2,
  });
  const a = trouvees.find((x) => submissionId && x.submissionId === submissionId) ?? trouvees[0];
  if (!a) return null;
  if (await retraitDe(a.id)) {
    return "Cet apporteur est retiré du réseau : remettez-le d'abord dans le réseau (fiche apporteur, « Remettre dans le réseau »).";
  }
  if (a.statut === "resilie") {
    return "Le contrat de cet apporteur est résilié : aucun e-mail de bienvenue ne part sans lien de dossier. Décidez d'abord de la suite depuis sa fiche apporteur.";
  }
  return null;
}

export async function preparerIssueApporteur(input: {
  calendlyEventId: string;
  issue: IssueApporteur;
  motPersonnel?: string | null;
  /** `true` à l'enregistrement : ouvre le dossier de l'apporteur. L'aperçu, lui, n'écrit rien. */
  ouvrirDossier?: boolean;
}): Promise<PreparationIssue> {
  const evt = await prisma.calendlyEvent.findUnique({
    where: { id: input.calendlyEventId },
    select: {
      id: true,
      eventTypeName: true,
      startTime: true,
      inviteeEmail: true,
      linkedSubmissionId: true,
    },
  });
  if (!evt) return { ok: false, message: "Rendez-vous introuvable." };
  if (!estAppelApporteur(evt.eventTypeName)) {
    return { ok: false, message: "Ce rendez-vous n'est pas un échange apporteur." };
  }
  // Rendez-vous orphelin : on CHERCHE la fiche (adresse confirmée par Calendly), sans rien écrire :
  // l'aperçu ne modifie aucune donnée. Le lien n'est posé qu'à l'enregistrement (action admin).
  if (!evt.linkedSubmissionId) {
    evt.linkedSubmissionId = await trouverFicheDuRendezVous(evt.id);
  }
  const evenement: EvenementIssue = {
    id: evt.id,
    startTime: evt.startTime,
    linkedSubmissionId: evt.linkedSubmissionId,
  };

  const ligne = evt.linkedSubmissionId
    ? await prisma.submission.findUnique({
        where: { id: evt.linkedSubmissionId },
        select: {
          id: true,
          locale: true,
          contactName: true,
          contactEmail: true,
          contactEmailHash: true,
          details: true,
          deletedAt: true,
        },
      })
    : null;
  const fiche: FicheIssue | null =
    ligne && !ligne.deletedAt
      ? { id: ligne.id, contactEmailHash: ligne.contactEmailHash, details: ligne.details }
      : null;
  const lignes = fiche ? await lignesDeLaPersonne(fiche) : [];

  // Les AUTRES échanges de la personne déjà notés « Absent » — par ses lignes,
  // et par l'adresse de l'invité (un échange pas encore rattaché compte aussi).
  const parPersonne = [
    ...(lignes.length > 0 ? [{ linkedSubmissionId: { in: lignes } }] : []),
    ...(evt.inviteeEmail ? [{ inviteeEmail: evt.inviteeEmail }] : []),
  ];
  const absencesAnterieures =
    parPersonne.length === 0
      ? 0
      : await prisma.rendezVousSuivi.count({
          where: {
            issue: "absent",
            calendlyEventId: { not: evt.id },
            calendlyEvent: { OR: parPersonne },
          },
        });

  const base = { ok: true as const, evenement, fiche, lignes, absencesAnterieures };
  const gabarit = gabaritDeLIssue(input.issue, absencesAnterieures);
  if (!gabarit) {
    const sansEmail =
      input.issue === "absent"
        ? "Deuxième absence : aucun nouveau créneau n'est proposé. Vous pouvez classer la personne « Non retenu »."
        : null;
    return { ...base, envoi: null, sansEmail };
  }

  // Un e-mail prévu : il faut une fiche, et une adresse vivante.
  if (!fiche || !ligne) {
    return {
      ok: false,
      message:
        "Ce rendez-vous n'est rattaché à aucune fiche candidat : impossible d'envoyer l'e-mail. Rattache-le d'abord depuis la fiche d'appel.",
    };
  }
  let email: string | null = null;
  let nom: string | null = null;
  try {
    email = decryptPii(ligne.contactEmail);
    nom = decryptPii(ligne.contactName);
  } catch (err) {
    Sentry.captureException(err, { tags: { action: "issue-apporteur", step: "pii" } });
  }
  if (
    !email ||
    nom === ERASED_PLACEHOLDER ||
    email.trim().toLowerCase().endsWith("@erased.local")
  ) {
    return {
      ok: false,
      message: "La fiche a été effacée ou son adresse est illisible : aucun e-mail ne peut partir.",
    };
  }

  let calendlyUrl: string | null = null;
  if (gabarit === "apporteur-issue-absent") {
    calendlyUrl = lienReservation();
    if (!calendlyUrl) {
      return {
        ok: false,
        message:
          "Le lien de réservation apporteur (CALENDLY_APPORTEUR_URL) est absent ou invalide : l'e-mail ne peut pas proposer de créneau.",
      };
    }
  }

  const deja = await dernierEnvoiIssue(gabarit, lignes);
  if (deja) {
    const sansEmail = `Cet e-mail est déjà parti (ou attend validation) depuis le ${jourMoisParis(deja)} : il ne sera pas renvoyé.`;
    // Bienvenue partie AVANT le démarrage du réseau (05/10) : aucun dossier en ligne. Rien
    // ne repart, mais la console oriente Will vers le seul geste utile.
    if (gabarit === "apporteur-issue-retenu") {
      const dossier = await ouvrirDossierDepuisCandidature(fiche.id, { creer: false }).catch(
        () => null,
      );
      // Dossier REFUSÉ : rien n'est proposé (un clic défairait le refus), on le dit.
      if (dossier && !dossier.ok && "refuseLe" in dossier) {
        const le = dossier.refuseLe ? ` le ${jourMoisParis(dossier.refuseLe)}` : "";
        return { ...base, envoi: null, sansEmail: `${sansEmail} Dossier refusé${le}.` };
      }
      if (dossier && !dossier.ok && !dossier.ferme) {
        return {
          ...base,
          envoi: null,
          sansEmail: `${sansEmail} Aucun dossier en ligne n'a encore été ouvert pour cette personne : utilisez « Ouvrir le dossier et envoyer le lien ».`,
          proposerDossier: true,
        };
      }
    }
    return { ...base, envoi: null, sansEmail };
  }

  // Démarrage manuel du réseau (2026-10-05) : « Retenu » met le lien personnel du dossier
  // en ligne de l'apporteur sous le bouton de l'e-mail. Le dossier n'est ouvert qu'à
  // l'enregistrement (l'aperçu n'écrit rien : il montre le lien s'il existe déjà, sinon un
  // lien d'exemple). Le lien ne doit JAMAIS faire échouer l'envoi : en cas de panne,
  // l'e-mail part sans lui (l'apporteur recevra le lien à la main).
  let dossierUrl: string | null = null;
  let dossierSigne = false;
  let apporteurDuDossier: string | null = null;
  // Adresse du DOSSIER quand il existe (elle peut différer de celle de la candidature).
  let adresseDossier: string | null = null;
  if (gabarit === "apporteur-issue-retenu") {
    // 🔴 AVANT d'ouvrir le dossier (relecture de a1, 07/10) : ouvrir un dossier REFUSÉ le
    // rouvre (nouveau lien). Un apporteur retiré, ou au contrat résilié, ne doit donc
    // jamais atteindre cette ouverture — aperçu comme envoi.
    const refus = await refusRetenu(email ?? "", fiche.id);
    if (refus) return { ok: false, message: refus };
    // 07/10 (relecture de a1) : à l'envoi, une panne à l'ouverture du dossier n'est plus
    // avalée. AUCUN e-mail ne part sans son lien : la console le dit, et l'on réessaie.
    const panne = {
      ok: false as const,
      message:
        "Le dossier en ligne n'a pas pu être ouvert : aucun e-mail n'est parti. Réessayez dans un instant.",
    };
    try {
      const dossier = await ouvrirDossierDepuisCandidature(fiche.id, {
        creer: input.ouvrirDossier === true,
      });
      if (dossier.ok) {
        dossierUrl = urlDossier(dossier.apporteurId, dossier.versionLien);
        // Un lien renouvelé ou révoqué (version > 1) peut avoir éteint l'ancien : on le redonne.
        if (dossier.versionLien === 1) apporteurDuDossier = dossier.apporteurId;
        adresseDossier = dossier.email.trim() || null;
        dossierSigne = dossier.statut === "a_verifier" || dossier.statut === "signe";
        if (!dossierUrl && input.ouvrirDossier === true) return panne;
      } else if (dossier.ferme) {
        // Dossier fermé (page « neutre ») : pas de Bienvenue SANS lien de dossier.
        return { ok: false, message: dossier.message };
      } else if (input.ouvrirDossier !== true) dossierUrl = urlDossierExemple();
      else return panne;
    } catch (err) {
      Sentry.captureException(err, { tags: { action: "issue-apporteur", step: "dossier-lien" } });
      if (input.ouvrirDossier === true) return panne;
    }
  }

  // Un seul e-mail porte le lien du dossier (W-P1-12, suite d'accueil allumée) : s'il est déjà parti
  // par le sien, la « Bienvenue » y renvoie au lieu de le répéter.
  let lienDejaEnvoye = false;
  if (dossierUrl && !dossierSigne && apporteurDuDossier && suiteAccueilActive()) {
    lienDejaEnvoye = await lienDossierDejaParti(apporteurDuDossier);
    if (lienDejaEnvoye) dossierUrl = null;
  }

  // « Retenu » qui porte le lien du contrat à SIGNER : la fiche des commissions, le livret et le
  // guide partent déjà en pièces jointes (facultatives : jamais d'erreur, liste vide si R2 est
  // en panne). Dossier déjà signé : rien, la contresignature les envoie.
  const annexes =
    gabarit === "apporteur-issue-retenu" && dossierUrl && !dossierSigne
      ? await annexesDeLEnvoiDuLien()
      : null;

  const mot = input.motPersonnel?.trim();
  const payload: Record<string, unknown> = {
    contactName: nom ?? "",
    ...(annexes?.payload ?? {}),
    ...(dossierUrl ? { dossierUrl } : {}),
    ...(lienDejaEnvoye ? { lienDossierDejaEnvoye: true } : {}),
    // Dossier déjà signé : la Bienvenue ne dit plus « Première étape : complétez… ».
    ...(dossierSigne ? { dossierSigne: true } : {}),
    // Sans contrat signé : la règle du contrat qu'on ferait signer. Déjà signé : « selon votre contrat ».
    ...(gabarit === "apporteur-issue-retenu"
      ? { departSixMois: dossierSigne ? "contrat" : departPropose() }
      : {}),
    ...(calendlyUrl ? { calendlyUrl } : {}),
    ...(gabarit === "apporteur-issue-absent" && evt.startTime
      ? { dateEchange: dateLongueParis(evt.startTime) }
      : {}),
    ...(mot ? { motPersonnel: mot } : {}),
  };
  return {
    ...base,
    envoi: {
      gabarit,
      destinataire: adresseDossier ?? email.trim(),
      locale: ligne.locale === "en" ? "en" : "fr",
      payload,
      ...(annexes && annexes.attachments.length > 0 ? { attachments: annexes.attachments } : {}),
    },
    sansEmail: null,
  };
}

/**
 * Les trois e-mails que ce module met en file, nommés EN TOUTES LETTRES : le
 * catalogue des e-mails (`server/email/apercu/catalogue.spec.ts`) retrouve
 * l'émetteur d'un gabarit à son nom littéral dans le fichier qui enfile.
 */
const GABARITS_ENVOYES: readonly GabaritIssueApporteur[] = [
  "apporteur-issue-absent",
  "apporteur-issue-retenu",
  "apporteur-issue-non-retenu",
];

export type ResultatEnvoiIssue =
  | { statut: "envoye" }
  | { statut: "en-validation" }
  | { statut: "retenu" }
  | { statut: "file-indisponible" };

/** Met l'e-mail préparé en file. Ne lève pas. */
export async function envoyerIssue(
  prep: Extract<PreparationIssue, { ok: true }>,
): Promise<ResultatEnvoiIssue | null> {
  if (!prep.envoi || !prep.fiche) return null;
  if (!GABARITS_ENVOYES.includes(prep.envoi.gabarit)) return { statut: "file-indisponible" };
  const cle = prep.fiche.contactEmailHash ?? `id-${prep.fiche.id}`;
  try {
    const r = await enqueueEmail(
      prep.envoi.gabarit,
      prep.envoi.destinataire,
      prep.envoi.locale,
      prep.envoi.payload,
      {
        entityType: "Submission",
        entityId: prep.fiche.id,
        jobId: jobIdIssue(prep.envoi.gabarit, cle),
        ...(prep.envoi.attachments && prep.envoi.attachments.length > 0
          ? { attachments: prep.envoi.attachments }
          : {}),
      },
    );
    if (r.garePourValidation) return { statut: "en-validation" };
    if (r.enqueued) return { statut: "envoye" };
    return r.retenu ? { statut: "retenu" } : { statut: "file-indisponible" };
  } catch (err) {
    Sentry.captureException(err, { tags: { action: "issue-apporteur", step: "envoi" } });
    return { statut: "file-indisponible" };
  }
}
