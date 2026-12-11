// L'issue de l'échange apporteur — les deux actions de la console (2026-09-28).
//
//   · `apercuIssueApporteurAction` rend l'e-mail EXACT (vrai gabarit, prénom
//     compris) sans rien envoyer ni écrire ;
//   · `enregistrerIssueApporteurAction` écrit le point (`rendez_vous_suivis`),
//     classe la fiche « Sans suite » pour un « Non retenu », puis envoie l'e-mail
//     confirmé — une fois par issue et par personne (`issue-apporteur-envoi.ts`).
//
// 🔑 RIEN NE PART SUR UN SEUL CLIC. Une issue qui prévoit un e-mail exige le
// champ `confirmer=oui`, que seul le bouton « Envoyer » de l'aperçu pose. Le
// serveur le revérifie : un formulaire qui l'oublie n'envoie rien.
//
// Garde : celle de l'écriture des appels (`peutVoirLesAppels` — super_admin,
// admin, editor : les mêmes rôles que les gestes de la fiche candidat).

"use server";

import { NOTE_RATTACHEMENT_AUTO } from "@/server/calendly/rattachement-orphelins";
import { assurerFicheApporteur } from "@/server/calendly/assurer-fiche-apporteur";
import { revalidatePath, updateTag } from "next/cache";
import * as Sentry from "@sentry/nextjs";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { decryptPii } from "@/lib/pii-crypto";
import { adminPath } from "@/lib/admin-path";
import type { ApercuLecteur } from "@/lib/email/apercu-lecteur";
import { apercuMasque } from "@/features/apporteurs-reseau/apercu-masque";
import { peutVoirLesAppels } from "@/features/admin-calendly/acces";
import { peutEngager } from "@/server/auth/habilitations";
import { appliquerTransition } from "@/features/admin-submissions/transitions";
import { estRendezVousApporteur } from "@/server/calendly/appel-apporteur";
import { annulerRelancesLeadApporteur } from "@/features/commercial-application/relances-lead-apporteur";
import {
  ISSUES_APPORTEUR,
  LIBELLE_ISSUE_APPORTEUR,
  MOT_PERSONNEL_MAX,
  classeSansSuite,
  issueApporteurSchema,
  lireFormulaireIssueApporteur,
  normaliserIssueApporteur,
  type IssueApporteur,
} from "./issue-apporteur";
import {
  envoyerIssue,
  preparerIssueApporteur,
  trouverFicheDuRendezVous,
  type ResultatEnvoiIssue,
} from "./issue-apporteur-envoi";
import { ouvrirDossierDepuisCandidature } from "@/features/apporteurs-reseau/donnees";
import { refusSiDossierOuvert } from "./dossier-ouvert";
import { envoyerLien } from "@/features/apporteurs-reseau/verification";
import { adresseConfirmee } from "@/server/calendly/fiche-rendez-vous-apporteur";
import { fetchCalendlyInvitee } from "@/server/calendly/api";
import { INBOX_COUNTS_TAG } from "@/features/admin-inbox/cache-tags";
import {
  apercuContratApporteurAction,
  type ApercuContratApporteur,
} from "./apercu-contrat-apporteur";

export type EtatIssueApporteur =
  { etat: "initial" } | { etat: "ok"; message: string } | { etat: "erreur"; message: string };

export type ApercuIssueApporteur =
  | { etat: "erreur"; message: string }
  | {
      etat: "apercu";
      issue: IssueApporteur;
      /** Présents seulement si un e-mail partira. */
      email: { sujet: string; html: string; destinataire: string; apercu: ApercuLecteur } | null;
      /** Pourquoi aucun e-mail ne partira (deuxième absence, déjà envoyé…). */
      sansEmail: string | null;
      /** L'e-mail partira SANS lien de dossier (dossier résilié) : dit AVANT l'envoi. */
      alerte?: string;
      /** Bienvenue déjà partie sans dossier : proposer « Ouvrir le dossier et envoyer le lien ». */
      proposerDossier?: true;
    };

async function sessionEcriture(): Promise<
  { id: string; email: string | null; role: string | undefined } | string
> {
  const session = await auth();
  if (!session?.user?.id) return "Session expirée : reconnectez-vous.";
  const role = (session.user as { role?: string }).role;
  if (!peutVoirLesAppels(role))
    return "Votre rôle ne permet pas d'enregistrer l'issue d'un échange.";
  return { id: session.user.id, email: session.user.email ?? null, role };
}

/**
 * « Retenu » et « Ouvrir le dossier » (relecture de a1, 2026-10-08) : ces gestes ouvrent un
 * dossier d'apporteur — contrat, pièces, données personnelles — et engagent l'organisme. Ils sont
 * réservés à l'ADMINISTRATEUR (même niveau que la contresignature), contrôlés ICI ; l'écran ne
 * fait que masquer les boutons (même test : `peutEngager(role, "contresigner")`). Fonction NON
 * exportée : dans un fichier « use server », un export deviendrait une action appelable.
 */
function peutRetenirUnApporteur(role: string | null | undefined): boolean {
  return peutEngager(role, "contresigner");
}
const REFUS_RETENIR =
  "« Retenu » et l'ouverture du dossier sont réservés à l'administrateur : ils ouvrent un contrat.";

/** L'issue DÉJÀ enregistrée pour CE rendez-vous (avant l'écriture du nouveau point), ou `null`. */
async function issueDejaEnregistree(calendlyEventId: string): Promise<string | null> {
  try {
    const avant = await prisma.rendezVousSuivi.findUnique({
      where: { calendlyEventId },
      select: { issue: true },
    });
    return avant?.issue ?? null;
  } catch (err) {
    Sentry.captureException(err, { tags: { action: "issue-apporteur", step: "issue-avant" } });
    return null;
  }
}

/**
 * Changement d'avis : « Retenu » ou « À revoir » enregistré sur un échange que « Non retenu »
 * avait classé remet en cours la fiche classée « Sans suite » — transition `remettre` existante
 * (désarchive, retire la marque `sansSuiteAt`). Rien d'autre ne la rouvre :
 *   · une autre issue (« Absent », « Reporté »…) ne touche pas la fiche ;
 *   · un « Sans suite » MANUEL, ou posé par un autre échange, n'est pas défait : seul le « Non
 *     retenu » de CE rendez-vous l'est (`issueAvant`).
 * `details` absent : on le lit. Rend la phrase à ajouter au message (vide si rien à faire).
 */
async function remettreSiSansSuite(
  ficheId: string,
  adminId: string,
  issue: IssueApporteur,
  issueAvant: string | null,
  details?: unknown,
): Promise<string> {
  if (issue !== "retenu" && issue !== "a_revoir") return "";
  try {
    let d = details;
    if (d === undefined) {
      const ligne = await prisma.submission.findUnique({
        where: { id: ficheId },
        select: { details: true },
      });
      d = ligne?.details;
    }
    const marque = (d as Record<string, unknown> | null | undefined)?.["sansSuiteAt"];
    if (typeof marque !== "string") return "";
    // « Sans suite » posé ailleurs (autre échange, geste manuel) : on ne le défait pas, mais on le dit
    // quand « Retenu » ouvre un contrat sur une fiche qui reste classée.
    if (issueAvant !== "non_retenu") {
      return issue === "retenu"
        ? " La fiche reste classée sans suite : remettez-la en cours si besoin."
        : "";
    }
    const t = await appliquerTransition(ficheId, "remettre", adminId);
    return t.ok
      ? " Fiche remise en cours (elle n'est plus « Sans suite »)."
      : " ⚠️ La fiche est restée « Sans suite » : remettez-la en cours depuis ses gestes.";
  } catch (err) {
    Sentry.captureException(err, { tags: { action: "issue-apporteur", step: "remettre" } });
    return " ⚠️ La fiche est peut-être restée « Sans suite » : vérifiez-la depuis ses gestes.";
  }
}

/**
 * Classe « Sans suite » APRÈS un dernier contrôle du dossier : un contrat a pu s'ouvrir entre le
 * premier contrôle et l'écriture (deux onglets). `refuse` : le classement est refusé (ou son
 * contrôle a échoué) — l'e-mail « Non retenu » ne doit alors PAS partir.
 */
async function classerSansSuiteSiLibre(
  ficheId: string,
  adminId: string,
): Promise<{ phrase: string; refuse: boolean }> {
  try {
    const refus = await refusSiDossierOuvert(ficheId);
    if (refus) {
      return { phrase: ` ⚠️ La fiche n'est PAS classée « Sans suite » : ${refus}`, refuse: true };
    }
  } catch (err) {
    Sentry.captureException(err, { tags: { action: "issue-apporteur", step: "dossier-ouvert" } });
    return {
      phrase: " ⚠️ La fiche n'a pas pu être classée « Sans suite » : faites-le depuis ses gestes.",
      refuse: true,
    };
  }
  const t = await appliquerTransition(ficheId, "sans-suite", adminId);
  return {
    phrase: t.ok
      ? " Fiche classée « Sans suite »."
      : " ⚠️ La fiche n'a pas pu être classée « Sans suite » : faites-le depuis ses gestes.",
    refuse: false,
  };
}

/** L'aperçu de l'e-mail que partira — rien n'est écrit, rien n'est envoyé. */
export async function apercuIssueApporteurAction(input: {
  calendlyEventId: string;
  issue: string;
  motPersonnel?: string | null;
}): Promise<ApercuIssueApporteur> {
  const qui = await sessionEcriture();
  if (typeof qui === "string") return { etat: "erreur", message: qui };
  if (!ISSUES_APPORTEUR.includes(input.issue as IssueApporteur)) {
    return { etat: "erreur", message: "Issue inconnue." };
  }
  const issue = input.issue as IssueApporteur;
  if (issue === "retenu" && !peutRetenirUnApporteur(qui.role))
    return { etat: "erreur", message: REFUS_RETENIR };
  const mot = (input.motPersonnel ?? "").trim().slice(0, MOT_PERSONNEL_MAX);
  try {
    const prep = await preparerIssueApporteur({
      calendlyEventId: input.calendlyEventId,
      issue,
      motPersonnel: mot || null,
    });
    if (!prep.ok) return { etat: "erreur", message: prep.message };
    if (classeSansSuite(issue) && prep.fiche) {
      const refus = await refusSiDossierOuvert(prep.fiche.id);
      if (refus) return { etat: "erreur", message: refus };
    }
    if (!prep.envoi) {
      return {
        etat: "apercu",
        issue,
        email: null,
        sansEmail: prep.sansEmail,
        ...(prep.proposerDossier ? { proposerDossier: true as const } : {}),
      };
    }
    // Même rendu que le worker (gabarit, langue, charge mise en file, vrai destinataire) ;
    // ce qui sort vers la console est masqué et inerte (aucun jeton, aucun lien cliquable).
    const rendu = await apercuMasque(
      prep.envoi.gabarit,
      prep.envoi.locale,
      prep.envoi.payload,
      prep.envoi.destinataire,
      // Les pièces que l'envoi joindra (annexes), sinon l'aperçu dit à tort « Aucune pièce jointe ».
      prep.envoi.attachments,
    );
    return {
      etat: "apercu",
      issue,
      email: {
        sujet: rendu.sujet,
        html: rendu.html,
        destinataire: rendu.destinataire,
        apercu: rendu.apercu,
      },
      sansEmail: null,
      ...(prep.alerteLien ? { alerte: prep.alerteLien } : {}),
    };
  } catch (err) {
    Sentry.captureException(err, { tags: { action: "issue-apporteur", step: "apercu" } });
    return {
      etat: "erreur",
      message: "L'aperçu n'a pas pu être préparé. Réessayez dans un instant.",
    };
  }
}

function phraseEnvoi(r: ResultatEnvoiIssue | null): string {
  if (!r) return "";
  switch (r.statut) {
    case "envoye":
      return " L'e-mail est parti.";
    case "en-validation":
      return " L'e-mail attend dans « Envois à valider ».";
    case "retenu":
      return " ⚠️ L'e-mail n'est PAS parti : l'adresse est retenue (opposition ou adresse invalide).";
    case "file-indisponible":
      return " ⚠️ L'e-mail n'est PAS parti : la file d'envoi ne répond pas. Réessayez dans un instant.";
  }
}

const NOTE_FICHE_CREEE =
  " Fiche candidat créée à partir du rendez-vous (aucun e-mail envoyé) : à compléter dans la console.";
const NOTE_FICHE_A_VERIFIER =
  " ⚠️ Fiche à vérifier : le rendez-vous apparaît dans « À envoyer » → Retenus sans fiche.";

/**
 * Rendez-vous orphelin : la fiche est rattachée OU CRÉÉE avant d'écrire l'issue
 * (`assurerFicheApporteur`, plan PLAN-FICHE-MANQUANTE). Adresse CONFIRMÉE par Calendly (jamais la
 * colonne). Écrit dans le journal ; rend la fiche et la phrase à ajouter au message. Homonymes, fiche
 * suspecte, adresse non confirmée : rien n'est écrit, l'issue s'enregistre quand même (note « à vérifier »).
 */
async function rattacherSiOrphelin(
  calendlyEventId: string,
  qui: { id: string; email: string | null },
): Promise<{ ficheId: string | null; note: string }> {
  try {
    const r = await assurerFicheApporteur(calendlyEventId, {
      source: "issue",
      auteur: { adminUserId: qui.id, libelle: qui.email ?? qui.id },
      relireCalendly: true,
    });
    switch (r.etat) {
      case "rattache":
        return { ficheId: r.submissionId, note: NOTE_RATTACHEMENT_AUTO };
      case "cree":
        return { ficheId: r.submissionId, note: NOTE_FICHE_CREEE };
      case "deja_rattache":
        return { ficheId: r.submissionId, note: "" };
      case "ignore":
        return {
          ficheId: null,
          note:
            r.motif === "homonymes_a_verifier" ||
            r.motif === "fiche_suspecte_a_verifier" ||
            r.motif === "adresse_non_confirmee"
              ? NOTE_FICHE_A_VERIFIER
              : "",
        };
      default:
        return { ficheId: null, note: "" };
    }
  } catch (err) {
    Sentry.captureException(err, { tags: { action: "issue-apporteur", step: "assurer-fiche" } });
    return { ficheId: null, note: "" };
  }
}

/**
 * « Enregistrer SANS envoyer d'e-mail » (2026-10-05, demande de Will : ne pas écrire
 * systématiquement à tout le monde). Même écriture du point que le chemin normal,
 * mais AUCUN e-mail, et rien de ce qui en dépend :
 *   · le dossier en ligne de l'apporteur n'est PAS ouvert (« Retenu ») ;
 *   · les rappels ne sont pas retouchés ;
 *   · la fiche n'est exigée nulle part : un rendez-vous non rattaché s'enregistre.
 * « Non retenu » classe tout de même la fiche « Sans suite » si elle est rattachée :
 * c'est ce qui arrête les relances automatiques, et cela n'écrit à personne.
 */
async function enregistrerSansEmail(
  saisie: Parameters<typeof normaliserIssueApporteur>[0],
  donnees: ReturnType<typeof normaliserIssueApporteur>,
  qui: { id: string; email: string | null },
): Promise<EtatIssueApporteur> {
  const evt = await prisma.calendlyEvent.findUnique({
    where: { id: saisie.calendlyEventId },
    select: { id: true, eventTypeName: true, typeRendezVous: true, linkedSubmissionId: true },
  });
  if (!evt) return { etat: "erreur", message: "Rendez-vous introuvable." };
  if (!estRendezVousApporteur(evt)) {
    return { etat: "erreur", message: "Ce rendez-vous n'est pas un échange apporteur." };
  }
  // « Non retenu » refusé si un dossier est ouvert : contrôle en LECTURE, AVANT tout rattachement
  // (la fiche d'un orphelin se cherche sans rien écrire).
  if (classeSansSuite(saisie.issue)) {
    try {
      const ficheLue = evt.linkedSubmissionId ?? (await trouverFicheDuRendezVous(evt.id));
      const refus = ficheLue ? await refusSiDossierOuvert(ficheLue) : null;
      if (refus) return { etat: "erreur", message: refus };
    } catch (err) {
      Sentry.captureException(err, { tags: { action: "issue-apporteur", step: "dossier-ouvert" } });
      return { etat: "erreur", message: "L'enregistrement a échoué. Réessayez dans un instant." };
    }
  }
  // Orphelin : rattachement automatique (adresse confirmée) avant de classer.
  let noteRattachement = "";
  if (!evt.linkedSubmissionId) {
    const r = await rattacherSiOrphelin(evt.id, qui);
    evt.linkedSubmissionId = r.ficheId;
    noteRattachement = r.note;
  }
  const issueAvant = await issueDejaEnregistree(evt.id);
  try {
    await prisma.rendezVousSuivi.upsert({
      where: { calendlyEventId: evt.id },
      create: { calendlyEventId: evt.id, ...donnees, suite: null, renseignePar: qui.email },
      update: { ...donnees, suite: null, renseignePar: qui.email, renseigneLe: new Date() },
    });
  } catch (err) {
    Sentry.captureException(err, { tags: { action: "issue-apporteur", step: "suivi-sans-email" } });
    return { etat: "erreur", message: "L'enregistrement a échoué. Réessayez dans un instant." };
  }
  let classement = "";
  if (classeSansSuite(saisie.issue) && evt.linkedSubmissionId) {
    classement = (await classerSansSuiteSiLibre(evt.linkedSubmissionId, qui.id)).phrase;
  } else if (evt.linkedSubmissionId) {
    classement = await remettreSiSansSuite(
      evt.linkedSubmissionId,
      qui.id,
      saisie.issue,
      issueAvant,
    );
  }
  try {
    await prisma.activityLog.create({
      data: {
        adminUserId: qui.id,
        action: "rendez_vous.issue_apporteur",
        targetType: evt.linkedSubmissionId ? "submission" : "calendly_event",
        targetId: evt.linkedSubmissionId ?? evt.id,
        changes: { calendlyEventId: evt.id, issue: saisie.issue, sansEmail: true },
      },
    });
  } catch (err) {
    Sentry.captureException(err, { tags: { action: "issue-apporteur", step: "journal" } });
  }
  revalidatePath(adminPath("fr", "rendez-vous"));
  revalidatePath(adminPath("fr", `contacts/appels/${evt.id}`));
  revalidatePath(adminPath("fr", "contacts/commercial"));
  updateTag("admin:rendez-vous-a-faire");
  return {
    etat: "ok",
    message: `Issue enregistrée : ${LIBELLE_ISSUE_APPORTEUR[saisie.issue]}. Aucun e-mail n'est parti.${noteRattachement}${classement}`,
  };
}

export async function enregistrerIssueApporteurAction(
  _precedent: EtatIssueApporteur,
  fd: FormData,
): Promise<EtatIssueApporteur> {
  const qui = await sessionEcriture();
  if (typeof qui === "string") return { etat: "erreur", message: qui };

  // Le bouton « sans e-mail » porte l'issue sous un autre nom : le chemin normal ne la voit pas.
  const veutSansEmail =
    typeof fd.get("issueSansEmail") === "string" && fd.get("issueSansEmail") !== "";
  if (veutSansEmail) fd.set("issue", String(fd.get("issueSansEmail")));

  const parsed = issueApporteurSchema.safeParse(lireFormulaireIssueApporteur(fd));
  if (!parsed.success) {
    return { etat: "erreur", message: parsed.error.issues[0]?.message ?? "Champs invalides." };
  }
  const saisie = parsed.data;
  if (saisie.issue === "retenu" && !peutRetenirUnApporteur(qui.role))
    return { etat: "erreur", message: REFUS_RETENIR };
  const donnees = normaliserIssueApporteur(saisie);
  if (veutSansEmail) return enregistrerSansEmail(saisie, donnees, qui);

  let prep;
  let noteRattachement = "";
  try {
    // 1) Lecture SEULE (ni rattachement, ni dossier) : de quoi contrôler avant d'écrire quoi que ce soit.
    const lecture = await preparerIssueApporteur({
      calendlyEventId: saisie.calendlyEventId,
      issue: saisie.issue,
      motPersonnel: saisie.motPersonnel,
    });
    if (!lecture.ok) return { etat: "erreur", message: lecture.message };
    // 2) 🔑 La confirmation de l'aperçu AVANT toute préparation qui écrit : sans elle, le dossier
    //    de l'apporteur ne doit pas s'ouvrir.
    if (lecture.envoi && fd.get("confirmer") !== "oui") {
      return {
        etat: "erreur",
        message:
          "Ouvrez l'aperçu de l'e-mail et confirmez l'envoi : rien ne part sans votre relecture.",
      };
    }
    // 3) « Non retenu » refusé tant qu'un dossier d'apporteur est ouvert.
    if (classeSansSuite(saisie.issue) && lecture.fiche) {
      const refus = await refusSiDossierOuvert(lecture.fiche.id);
      if (refus) return { etat: "erreur", message: refus };
    }
    // 4) Seulement maintenant : le lien est écrit (et journalisé), puis le dossier s'ouvre.
    noteRattachement = (await rattacherSiOrphelin(saisie.calendlyEventId, qui)).note;
    prep = await preparerIssueApporteur({
      calendlyEventId: saisie.calendlyEventId,
      issue: saisie.issue,
      motPersonnel: saisie.motPersonnel,
      ouvrirDossier: true,
    });
  } catch (err) {
    Sentry.captureException(err, { tags: { action: "issue-apporteur", step: "preparation" } });
    return { etat: "erreur", message: "L'enregistrement a échoué. Réessayez dans un instant." };
  }
  if (!prep.ok) return { etat: "erreur", message: prep.message };

  // Un e-mail prévu ne part que CONFIRMÉ depuis l'aperçu.
  if (prep.envoi && fd.get("confirmer") !== "oui") {
    return {
      etat: "erreur",
      message:
        "Ouvrez l'aperçu de l'e-mail et confirmez l'envoi : rien ne part sans votre relecture.",
    };
  }

  // 🔑 « Non retenu » : dernier contrôle sur la fiche RETENUE par la préparation (après rattachement).
  if (classeSansSuite(saisie.issue) && prep.fiche) {
    try {
      const refus = await refusSiDossierOuvert(prep.fiche.id);
      if (refus) return { etat: "erreur", message: refus };
    } catch (err) {
      Sentry.captureException(err, { tags: { action: "issue-apporteur", step: "dossier-ouvert" } });
      return { etat: "erreur", message: "L'enregistrement a échoué. Réessayez dans un instant." };
    }
  }
  const issueAvant = await issueDejaEnregistree(saisie.calendlyEventId);

  try {
    await prisma.rendezVousSuivi.upsert({
      where: { calendlyEventId: saisie.calendlyEventId },
      create: {
        calendlyEventId: saisie.calendlyEventId,
        ...donnees,
        suite: null,
        renseignePar: qui.email,
      },
      update: { ...donnees, suite: null, renseignePar: qui.email, renseigneLe: new Date() },
    });
  } catch (err) {
    Sentry.captureException(err, { tags: { action: "issue-apporteur", step: "suivi" } });
    return { etat: "erreur", message: "L'enregistrement a échoué. Réessayez dans un instant." };
  }

  // « Non retenu » : la fiche est classée « Sans suite » — archivée, marquée,
  // et TOUTE relance future s'arrête (`estClose` dans la lecture des rappels
  // de l'invitation, retrait des rappels « ton dossier t'attend »).
  let classement = "";
  let classementRefuse = false;
  if (classeSansSuite(saisie.issue) && prep.fiche) {
    const c = await classerSansSuiteSiLibre(prep.fiche.id, qui.id);
    classement = c.phrase;
    classementRefuse = c.refuse;
  } else if (prep.fiche) {
    classement = await remettreSiSansSuite(
      prep.fiche.id,
      qui.id,
      saisie.issue,
      issueAvant,
      prep.fiche.details,
    );
  }
  // « Retenu » : plus aucun « ton dossier t'attend ». Les rappels de
  // l'invitation, eux, sont déjà arrêtés par la réservation de l'échange.
  if (saisie.issue === "retenu" && prep.envoi) {
    try {
      await annulerRelancesLeadApporteur(
        prep.envoi.destinataire,
        "Envoi annulé : la personne a été retenue après son échange.",
      );
    } catch (err) {
      Sentry.captureException(err, { tags: { action: "issue-apporteur", step: "relances" } });
    }
  }

  // Classement refusé (un contrat vient de s'ouvrir) : pas d'e-mail « Non retenu ».
  const envoi = classementRefuse ? null : await envoyerIssue(prep);

  try {
    await prisma.activityLog.create({
      data: {
        adminUserId: qui.id,
        action: "rendez_vous.issue_apporteur",
        targetType: prep.fiche ? "submission" : "calendly_event",
        targetId: prep.fiche?.id ?? saisie.calendlyEventId,
        // Aucune donnée personnelle : les identifiants suffisent.
        changes: {
          calendlyEventId: saisie.calendlyEventId,
          issue: saisie.issue,
          ...(donnees.noteSur20 !== null ? { noteSur20: donnees.noteSur20 } : {}),
          ...(prep.envoi ? { gabarit: prep.envoi.gabarit, envoi: envoi?.statut ?? null } : {}),
          ...(prep.sansEmail ? { sansEmail: true } : {}),
        },
      },
    });
  } catch (err) {
    Sentry.captureException(err, { tags: { action: "issue-apporteur", step: "journal" } });
  }

  revalidatePath(adminPath("fr", "rendez-vous"));
  revalidatePath(adminPath("fr", `contacts/appels/${saisie.calendlyEventId}`));
  revalidatePath(adminPath("fr", "contacts/commercial"));
  if (prep.fiche) revalidatePath(adminPath("fr", `contacts/commercial/${prep.fiche.id}`));
  updateTag("admin:rendez-vous-a-faire");

  const base = `Issue enregistrée : ${LIBELLE_ISSUE_APPORTEUR[saisie.issue]}.`;
  const sansEmail = prep.sansEmail ? ` ${prep.sansEmail}` : "";
  const alerte = prep.alerteLien ? ` ⚠️ ${prep.alerteLien}` : "";
  const message = `${base}${noteRattachement}${classement}${phraseEnvoi(envoi)}${sansEmail}${alerte}`;
  const echecEnvoi = envoi?.statut === "retenu" || envoi?.statut === "file-indisponible";
  return echecEnvoi ? { etat: "erreur", message } : { etat: "ok", message };
}

/**
 * « Ouvrir le dossier et envoyer le lien » (07/10) : pour une personne accueillie AVANT le
 * démarrage du réseau, dont la Bienvenue est partie sans dossier. Ouvre le dossier en ligne
 * (relié à sa fiche candidat) et envoie l'e-mail « lien du dossier ». Une seule fois : un
 * dossier déjà ouvert renvoie vers la fiche apporteur, où le lien se renvoie sciemment.
 */
export async function ouvrirDossierEtEnvoyerLienAction(input: {
  calendlyEventId: string;
}): Promise<EtatIssueApporteur> {
  const qui = await sessionEcriture();
  if (typeof qui === "string") return { etat: "erreur", message: qui };
  if (!peutRetenirUnApporteur(qui.role)) return { etat: "erreur", message: REFUS_RETENIR };
  const evt = await prisma.calendlyEvent.findUnique({
    where: { id: input.calendlyEventId },
    select: { id: true, linkedSubmissionId: true, eventTypeName: true, typeRendezVous: true },
  });
  // Un appel CLIENT (ou tout autre rendez-vous) n'ouvre jamais un contrat d'apporteur.
  if (evt && !estRendezVousApporteur(evt)) {
    return { etat: "erreur", message: "Ce rendez-vous n'est pas un échange apporteur." };
  }
  let ficheId = evt?.linkedSubmissionId ?? null;
  if (evt && !ficheId) ficheId = (await rattacherSiOrphelin(evt.id, qui)).ficheId;
  if (!evt || !ficheId) {
    return {
      etat: "erreur",
      message:
        "Ce rendez-vous n'est rattaché à aucune fiche candidat. Si la personne a réservé avec une autre adresse, choisissez sa fiche dans le sélecteur de la fiche d'appel.",
    };
  }
  evt.linkedSubmissionId = ficheId;
  try {
    const avant = await ouvrirDossierDepuisCandidature(evt.linkedSubmissionId, { creer: false });
    if (avant.ok) {
      return {
        etat: "erreur",
        message:
          "Un dossier en ligne existe déjà pour cette personne : renvoyez le lien depuis sa fiche apporteur.",
      };
    }
    if (avant.ferme) return { etat: "erreur", message: avant.message };
    if ("refuseLe" in avant) {
      return {
        etat: "erreur",
        message: "Ce dossier a été refusé : il n'est pas rouvert depuis ce bouton.",
      };
    }
    // La fiche est déjà reliée au dossier d'une autre adresse (« Nouvel apporteur ») : le dire.
    const relie = await prisma.apporteurReseau.findUnique({
      where: { submissionId: evt.linkedSubmissionId },
      select: { prenom: true, nom: true },
    });
    if (relie) {
      const nomRelie = [decryptPii(relie.prenom), decryptPii(relie.nom)].filter(Boolean).join(" ");
      return {
        etat: "erreur",
        message: `Cette fiche est déjà reliée au dossier de ${nomRelie || "un autre apporteur"} : ouvrez-le depuis Apporteurs.`,
      };
    }
    let dossier: Awaited<ReturnType<typeof ouvrirDossierDepuisCandidature>>;
    try {
      dossier = await ouvrirDossierDepuisCandidature(evt.linkedSubmissionId, { creer: true });
    } catch (err) {
      // Deux appels simultanés : la base n'admet qu'un dossier par fiche (`submissionId` unique).
      // Le second perd la course : « déjà ouvert », et AUCUN e-mail (le premier envoie le sien).
      if ((err as { code?: unknown } | null)?.code === "P2002") {
        return {
          etat: "erreur",
          message:
            "Dossier déjà ouvert pour cette personne (un autre clic vient de l'ouvrir) : renvoyez le lien depuis sa fiche apporteur si besoin.",
        };
      }
      throw err;
    }
    if (!dossier.ok) return { etat: "erreur", message: dossier.message };
    const r = await envoyerLien(
      dossier.apporteurId,
      null,
      undefined,
      false,
      `apporteur-dossier-lien-${dossier.apporteurId}-ouverture`,
    );
    try {
      await prisma.activityLog.create({
        data: {
          adminUserId: qui.id,
          action: "rendez_vous.dossier_ouvert_apres_bienvenue",
          targetType: "submission",
          targetId: evt.linkedSubmissionId,
          changes: { calendlyEventId: evt.id, apporteurId: dossier.apporteurId },
        },
      });
    } catch (err) {
      Sentry.captureException(err, {
        tags: { action: "issue-apporteur", step: "journal-dossier" },
      });
    }
    revalidatePath(adminPath("fr", "rendez-vous"));
    revalidatePath(adminPath("fr", `contacts/appels/${evt.id}`));
    revalidatePath(adminPath("fr", `apporteurs/${dossier.apporteurId}`));
    return r.ok
      ? { etat: "ok", message: `Dossier ouvert. ${r.message}` }
      : { etat: "erreur", message: `Dossier ouvert, mais le lien n'est pas parti : ${r.message}` };
  } catch (err) {
    Sentry.captureException(err, { tags: { action: "issue-apporteur", step: "ouvrir-dossier" } });
    return {
      etat: "erreur",
      message: "Le dossier n'a pas pu être ouvert. Réessayez dans un instant.",
    };
  }
}

/**
 * Retour de `creerFicheEtPreparerContratAction` : le même que l'aperçu du contrat, plus
 * `ficheCreee` (vrai seulement si CET appel a créé une fiche ; faux si elle existait ou a été
 * rattachée). Présent aussi en erreur : une fiche peut exister même si l'aperçu échoue.
 */
export type CreerFicheEtPreparerContrat = ApercuContratApporteur & { ficheCreee: boolean };

/**
 * Un seul geste : crée la fiche candidat du rendez-vous si besoin, puis rend l'aperçu du contrat.
 * AUCUN e-mail ne part ici : l'envoi reste `ouvrirDossierEtEnvoyerLienAction`, après « Confirmer ».
 * Une fiche déjà présente à la même adresse (la plus récente) est reprise ; une fiche suspecte (robot)
 * n'est jamais reprise ni doublée : refus, un humain tranche (jamais de fusion automatique).
 */
export async function creerFicheEtPreparerContratAction(input: {
  calendlyEventId: string;
}): Promise<CreerFicheEtPreparerContrat> {
  const refus = (message: string, ficheCreee = false): CreerFicheEtPreparerContrat => ({
    etat: "erreur",
    message,
    ficheCreee,
  });
  const qui = await sessionEcriture();
  if (typeof qui === "string") return refus(qui);
  if (!peutRetenirUnApporteur(qui.role)) return refus(REFUS_RETENIR);
  let ficheCreee = false;
  // Fiche existante reprise : le rendez-vous est rattaché sans que cet appel ait créé de fiche.
  let rattacheExistante = false;
  // Une fiche vient d'être créée ou reliée : l'écran, le compteur et la liste doivent le savoir,
  // y compris quand on sort en refus juste après.
  const rafraichir = (rdvId: string): void => {
    revalidatePath(adminPath("fr", "rendez-vous"));
    revalidatePath(adminPath("fr", `contacts/appels/${rdvId}`));
    revalidatePath(adminPath("fr", "contacts/commercial"));
    updateTag(INBOX_COUNTS_TAG);
  };
  try {
    const rdv = await prisma.calendlyEvent.findUnique({
      where: { id: input.calendlyEventId },
      select: {
        id: true,
        status: true,
        eventTypeName: true,
        typeRendezVous: true,
        linkedSubmissionId: true,
        linkedJobApplicationId: true,
        inviteeUri: true,
        eventUri: true,
        rawPayload: true,
      },
    });
    if (!rdv) return refus("Rendez-vous introuvable.");
    if (
      !estRendezVousApporteur({
        eventTypeName: rdv.eventTypeName,
        typeRendezVous: rdv.typeRendezVous,
      })
    ) {
      return refus("Ce rendez-vous n'est pas un échange apporteur.");
    }
    if (rdv.status === "canceled") return refus("Ce rendez-vous est annulé.");
    if (rdv.linkedJobApplicationId && !rdv.linkedSubmissionId) {
      return refus("Ce rendez-vous est rattaché à une candidature, pas à une fiche apporteur.");
    }
    if (!rdv.linkedSubmissionId) {
      // 🔴 La charge brute est écrite sans filtre par la route publique : on RELIT l'invité auprès
      // de Calendly (adresse, nom, téléphone) et on exige que l'adresse concorde. Ce sont ces
      // valeurs confirmées, jamais les colonnes, qui créent la fiche.
      const lue = adresseConfirmee(rdv.rawPayload);
      const invite = await fetchCalendlyInvitee(rdv.inviteeUri, rdv.eventUri);
      const confirmee = invite.ok ? invite.data.inviteeEmail?.trim().toLowerCase() : null;
      if (!lue || !invite.ok || !confirmee || confirmee !== lue.trim().toLowerCase()) {
        return refus(
          "Adresse non confirmée par Calendly : cliquez « Enrichir depuis Calendly », puis réessayez.",
        );
      }
      // L'annulation est aussi lue dans la réponse fraîche de Calendly, pas seulement en base.
      if (invite.data.calendlyStatus === "canceled") return refus("Ce rendez-vous est annulé.");
      const issue = await assurerFicheApporteur(rdv.id, {
        source: "console",
        auteur: { adminUserId: qui.id, libelle: qui.email ?? qui.id },
        confirme: {
          email: confirmee,
          nom: invite.data.inviteeName,
          telephone: invite.data.inviteePhone,
          reponses: null,
        },
        forcerSiHomonymes: true,
      });
      if (issue.etat === "cree") {
        ficheCreee = true;
      } else if (issue.etat === "rattache") {
        // Une fiche existait à cette adresse (ou au nom) : le rendez-vous y est rattaché.
        rattacheExistante = true;
      } else if (issue.etat === "deja_rattache") {
        rafraichir(rdv.id);
        return refus("Le rendez-vous a été rattaché entre-temps : rechargez la page.");
      } else if (issue.etat === "ignore" && issue.motif === "rattache_entre_temps") {
        // La création a été annulée avec la transaction : aucune fiche n'a été créée par CE geste.
        rafraichir(rdv.id);
        return refus("Le rendez-vous a été rattaché entre-temps : rechargez la page.");
      } else if (issue.etat === "ignore" && issue.motif === "annule") {
        return refus("Ce rendez-vous est annulé : aucune fiche créée.");
      } else if (issue.etat === "ignore" && issue.motif === "fiche_suspecte_a_verifier") {
        return refus(
          "Une fiche suspecte (robot) existe à cette adresse : rattachez la bonne fiche à la main (sélecteur de la fiche d'appel).",
        );
      } else {
        return refus("Aucune fiche créée : adresse inutilisable.");
      }
      rafraichir(rdv.id);
    }
    const apercu = await apercuContratApporteurAction({ calendlyEventId: rdv.id });
    if (rattacheExistante && apercu.etat === "erreur") {
      return {
        ...apercu,
        message: `Rendez-vous rattaché à la fiche existante. ${apercu.message}`,
        ficheCreee,
      };
    }
    return { ...apercu, ficheCreee };
  } catch (err) {
    Sentry.captureException(err, { tags: { action: "issue-apporteur", step: "fiche-et-contrat" } });
    return refus("La fiche n'a pas pu être préparée. Réessayez dans un instant.", ficheCreee);
  }
}
