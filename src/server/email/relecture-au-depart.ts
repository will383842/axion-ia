/**
 * Le FILET DU DÉPART, par gabarit (lot CAMP-1, 08 §12.3 couche 3).
 *
 * `enqueueEmail` vérifie à l'enfilage, donc l'état de CET instant. Un rappel retardé, ou
 * garé en corbeille, part des heures ou des jours plus tard : une réservation, une
 * opposition, une fin de collaboration arrivées entre-temps ne se lisent qu'ici, juste
 * avant l'envoi. Chaque gabarit relu déclare son LECTEUR : il rend le motif de la retenue,
 * ou `null` si l'envoi peut partir. Un envoi retenu est clos « annulé », jamais « échec ».
 *
 * ⚠️ SUR LE TRAJET DU WORKER D'E-MAILS : base, déchiffrement, règles pures — ni
 * `server-only`, ni Next, ni `queues.ts`. Gardé par
 * `workers/__tests__/email-worker.opposition.graphe-worker.spec.ts`.
 *
 * 🔴 Les lecteurs des formateurs indépendants sont en ÉCHEC FERMÉ : une base muette
 * RETIENT. L'entrée apporteur garde son comportement exact (`motifRetenueRelanceInvitation`
 * inchangée).
 *
 * Vérification n° 2 (V2-P-1 à V2-P-4, V2-P-7) : chaque RELANCE de campagne aux formateurs
 * (F9, F18, F45, F27, F21, F61) est relue avec les règles du passage qui l'a décidée —
 * ses interrupteurs (mère et filles), son objet (contrat signé, lettre signée, numéro
 * transmis, bilan remis), la réponse du formateur depuis l'envoi de départ, l'opposition.
 * Le code F17 l'est sur son échéance.
 */

import { delaisClientActifs } from "@/server/qualiopi/devis/delai-client";
import {
  refusPaiementFacture,
  SELECT_LIENS_DEVIS_FACTURE,
} from "@/server/qualiopi/devis/retractation/garde-paiement";
import { messageDelaiClientRelanceRefusee } from "@/server/qualiopi/devis/email-devis-en-attente";
import { demandeTerminee } from "@/lib/equipe/demande-terminee";
import {
  aUnRetrait,
  eligibiliteInvitationPage,
} from "@/features/apporteurs-reseau/page-equipe-eligibilite";
import {
  interrupteurAllumeOuLeve,
  receptionAppelEnService,
  offreDejaPosee,
} from "@/server/equipe/demandes/reception-en-service";
import { declarationTranchee } from "@/server/equipe/demandes/declaration-tranchee";
import {
  dateEnClairParis,
  emailsReservationActifs,
} from "@/features/apporteurs-reseau/emails-reservation-regles";
import { lirePropositionsOuvertes } from "@/features/apporteurs-reseau/propositions-ouvertes";
import { motifRetenueRelanceInvitation } from "@/features/commercial-application/relance-invitation-etat";
import { GABARIT_RELANCE_INVITATION } from "@/lib/commercial-application/relance-invitation";
import {
  GABARITS_ARGENT_FORMATEUR,
  GABARITS_FORMATEUR_INDEPENDANT,
  GABARITS_SOLLICITATION_FORMATEUR,
  type GabaritFormateurIndependant,
} from "@/lib/email/templates/formateur-independant-textes";
import {
  NOM_APPEL_CLIENT_ESSAI,
  NOM_APPEL_DECISION_DECLARATION,
  NOM_APPEL_QUESTION_DECLARATION,
  NOMS_APPEL_APPORTEUR,
  VERSION_CHARGE_APPEL,
} from "@/lib/email/templates/demande-appel-noms";
import { decryptPii } from "@/lib/pii-crypto";
import { dateDeMiseAEcart } from "@/server/email/verdict-envoi";
import { relireCopieConvocation } from "@/server/email/relecture-copie-convocation";
import { estInscriptionActive } from "@/server/qualiopi/inscriptions/inscriptions-actives";
import { payeurDe } from "@/server/qualiopi/notifications/champs-convocation";
import {
  empreinteEtatSession,
  SELECTION_ETAT_ANNONCE,
} from "@/server/qualiopi/sessions/etat-annonce";
import {
  MOTIF_ATTRIBUEE_PAR_AXION,
  motifRetenueAppel,
  type LigneRegleAppel,
} from "@/server/email/motif-retenue-appel";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { CLE_CODE_SIGNATURE } from "@/server/email/code-en-file";
import { CLE_DEPART_RELANCE, reponsesFormateurs } from "@/server/relances/reponses-formateurs";
import {
  rendreLienPrecedent,
  ligneDuLien,
  empreinteJeton,
  jetonDuLienSignature,
} from "@/server/qualiopi/documents/signature/lien-precedent";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { prisma } from "@/lib/prisma";
import { VARIANTES_VALIDEES_A_PART } from "@/server/email/textes-formateurs-a-valider";
import { capturerMessage } from "@/lib/observability/sentry-capture";
import { sendTelegram } from "@/lib/telegram";
import {
  MOTIF_RELANCE_DEVIS_INTROUVABLE,
  motifRelanceDevisSansObjet,
} from "@/server/qualiopi/devis/relance-devis-sans-objet";
import { blocageCumule } from "@/server/qualiopi/documents/signature/echecs-cumules";
import { estTexteValide } from "@/server/email/textes-valides";
import { lireTextesValides } from "@/server/email/textes-valides-lecture";
import { interrupteurAllume } from "@/server/qualiopi/formateurs-independants/interrupteur-allume";
import {
  lireDrapeauEnvoi,
  type CleEnvoi,
} from "@/server/qualiopi/formateurs-independants/interrupteurs";
import { ndaEstEnCours } from "@/server/qualiopi/formateurs-independants/nda-en-cours";
import { lireEtatsInterrupteurs } from "@/server/qualiopi/formateurs-independants/interrupteurs-etat";

/** Ce que le lecteur reçoit du job. */
export interface JobAuDepart {
  readonly template: string;
  /** L'adresse du destinataire (relue pour l'opposition d'une sollicitation formateur). */
  readonly to?: string | undefined;
  readonly entityType?: string | undefined;
  readonly entityId?: string | undefined;
  /** Le payload du job (relances de pièces : `origineRelance`, jamais une adresse). */
  readonly payload?: unknown;
  /** L'identifiant du job BullMQ (`job.id`) : la clé d'enfilage dit quel chemin l'a posé. */
  readonly jobId?: string | undefined;
}

export type LecteurAuDepart = (job: JobAuDepart) => Promise<string | null>;

/** Rappels de l'invitation apporteur (2026-09-27) : comportement d'origine, inchangé. */
const relireRelanceInvitationApporteur: LecteurAuDepart = async (job) => {
  if (job.entityType !== "Submission" || !job.entityId) {
    return "rappel d'invitation sans fiche liée — état invérifiable";
  }
  return motifRetenueRelanceInvitation(job.entityId);
};

/**
 * Invitation à créer sa page, rang 0 (15 minutes après la contresignature) : l'éligibilité est relue AU DÉPART.
 * Page demandée, brouillon commencé, refus, préavis, retrait ou contrat non signé entre-temps → retenue
 * (clos « annulé », sans essai compté). Rappels (rang 1 et 2) et accord v2 : inchangés (rien de plus à lire).
 * Échec fermé : une base muette fait réessayer le job (jamais d'envoi sans relecture).
 */
const relireInvitationPageRang0: LecteurAuDepart = async (job) => {
  const p = (job.payload ?? {}) as { variante?: unknown; rappel?: unknown };
  const estRang0 =
    (p.variante === undefined || p.variante === "invitation") &&
    (p.rappel === undefined || p.rappel === 0);
  if (!estRang0) {
    // Rappels (rang 1 et 2) de l'invitation : l'interrupteur `equipe.rappels`, lu à la programmation, est relu
    // aussi au départ (éteint entre-temps = rien ne part). Accord v2 : inchangé. Base muette : l'erreur remonte.
    const estRappel =
      (p.variante === undefined || p.variante === "invitation") &&
      (p.rappel === 1 || p.rappel === 2);
    if (estRappel && !(await interrupteurEquipeActif(CLES_EQUIPE.rappels))) {
      return "rappel d'invitation : rappels éteints (equipe.rappels)";
    }
    return null;
  }
  if (job.entityType !== "ApporteurReseau" || !job.entityId) return null;
  const e = await eligibiliteInvitationPage(job.entityId);
  if (!e.ok) return `invitation à créer sa page : plus d'actualité (${e.motif})`;
  // Interrupteur `equipe.invitation_auto` : relu au départ pour la seule invitation AUTOMATIQUE, reconnue à la
  // clé du job (`-r0-contresignature`, seule clé sans date : `jobIdInvitationPage`). On ne cherche pas une ligne
  // de rang 0 par apporteur : il peut y en avoir plusieurs (console, groupe) et elle ne dit pas quel job part.
  // Console et groupe (clés datées) restent gardés par `equipe.ma_page_v2` à l'enfilage. Base muette : l'erreur remonte.
  if (
    job.jobId?.endsWith("-r0-contresignature") === true &&
    !(await interrupteurEquipeActif(CLES_EQUIPE.invitationAuto))
  ) {
    return "invitation à créer sa page : invitation automatique éteinte (equipe.invitation_auto)";
  }
  return null;
};

/**
 * Marque d'effacement posée par `rgpd-erase.ts` (`ERASED_PLACEHOLDER`). Copie LOCALE : ce
 * module est sur le trajet du worker et `rgpd-erase.ts` n'a rien à y faire. L'égalité est
 * vérifiée par `email-worker.formateur-au-depart.spec.ts`.
 */
export const MARQUE_EFFACEMENT = "[erased-rgpd-art17]";

const estEffacee = (adresse: string): boolean =>
  adresse.endsWith("@erased.local") || adresse === MARQUE_EFFACEMENT;

/**
 * La fiche d'un formateur (ou sa candidature) a-t-elle disparu ou été effacée ?
 * Lève si la base ne répond pas : l'appelant RETIENT.
 */
async function ficheFormateurEffacee(entityType: string, id: string): Promise<boolean> {
  if (entityType === "Trainer") {
    const t = await prisma.trainer.findUnique({ where: { id }, select: { email: true } });
    return t === null || estEffacee(t.email);
  }
  const a = await prisma.jobApplication.findUnique({ where: { id }, select: { email: true } });
  if (a === null) return true;
  // Échec fermé : une adresse indéchiffrable est un état invérifiable — on retient.
  const adresse = decryptPii(a.email);
  return typeof adresse !== "string" || estEffacee(adresse);
}

async function finDeCollaboration(id: string): Promise<boolean> {
  const t = await prisma.trainer.findUnique({
    where: { id },
    select: { finCollaborationAt: true },
  });
  return t?.finCollaborationAt != null;
}

/**
 * La VARIANTE validée à part que porte ce job, s'il en porte une — la même lecture que
 * l'enfilage (`varianteAValider`, `envois.ts`) : l'étape du payload.
 */
function varianteDuJob(gabarit: GabaritFormateurIndependant, payload: unknown): string | undefined {
  const etape =
    payload !== null && typeof payload === "object"
      ? (payload as Record<string, unknown>).etape
      : undefined;
  return typeof etape === "number" ? VARIANTES_VALIDEES_A_PART[gabarit]?.[etape] : undefined;
}

/**
 * Tout e-mail aux formateurs indépendants : le texte doit être encore validé au départ
 * (une validation retirée retient même un e-mail approuvé en corbeille), la fiche doit
 * exister, et une fin de collaboration ne laisse partir que l'argent.
 */
const relireFormateur: LecteurAuDepart = async (job) => {
  const gabarit = job.template as GabaritFormateurIndependant;
  if ((job.entityType !== "Trainer" && job.entityType !== "JobApplication") || !job.entityId) {
    return "e-mail formateur sans fiche liée — état invérifiable";
  }
  try {
    const etats = await lireEtatsInterrupteurs();
    if (!lireDrapeauEnvoi(etats, "textes_valides"))
      return "textes des e-mails formateurs non validés";
    const registre = await lireTextesValides();
    if (!estTexteValide(registre, gabarit)) return "texte de cet e-mail non validé";
    // V1-D-3 : la variante aussi, comme à l'enfilage — une variante changée depuis sa
    // validation ne part pas, même déjà en file.
    const variante = varianteDuJob(gabarit, job.payload);
    if (variante !== undefined && !estTexteValide(registre, gabarit, variante)) {
      return "variante de cet e-mail non validée";
    }
    // L'opposition est déjà relue par le verdict du worker, mais en échec OUVERT (règle
    // historique des apporteurs). Pour une sollicitation formateur, on la relit ici en
    // échec FERMÉ : une table muette retient.
    // V2-P-4 : une RELANCE de campagne aussi — le moteur des campagnes ne la décide pas
    // pour une personne opposée (`decisionCampagne`, motif `opposition`), le départ suit la
    // même règle. L'envoi de départ d'une obligation (F16, F26…) n'est pas concerné.
    const relance = estRelanceDeCampagne(gabarit, job.payload);
    if (GABARITS_SOLLICITATION_FORMATEUR.has(gabarit) || relance) {
      const empreinte = job.to ? hashEmailForLookup(job.to) : null;
      if (empreinte === null) return "destinataire invérifiable — retenu par prudence";
      const opposition = await prisma.emailOpposition.findUnique({
        where: { emailHash: empreinte },
        select: { id: true },
      });
      if (opposition !== null) {
        return relance
          ? "la personne s'est opposée aux relances"
          : "la personne s'est opposée aux sollicitations";
      }
    }
    if (await ficheFormateurEffacee(job.entityType, job.entityId)) {
      return "la fiche a été supprimée ou effacée (RGPD)";
    }
    if (
      job.entityType === "Trainer" &&
      !GABARITS_ARGENT_FORMATEUR.has(gabarit) &&
      (await finDeCollaboration(job.entityId))
    ) {
      return "fin de collaboration : seuls les e-mails d'argent partent";
    }
    return null;
  } catch {
    return "état illisible au départ — retenu par prudence";
  }
};

/**
 * Relances des pièces à renouveler (F40, F41 — lot L13b) : le filet commun des
 * formateurs, PUIS la campagne relue pour CETTE fiche et CETTE pièce (population stricte,
 * pièce toujours à renouveler, dépôt, opposition — classe B —, rebond, interrupteurs).
 * Import paresseux : `pieces-relances.ts` importe ce module (marque d'effacement).
 */
const GABARITS_RELANCE_PIECE: ReadonlySet<string> = new Set([
  "formateur-vigilance",
  "formateur-piece-a-renouveler",
]);

const relireRelancePiece: LecteurAuDepart = async (job) => {
  const commun = await relireFormateur(job);
  if (commun !== null) return commun;
  try {
    const { motifRetenueRelancePiece } =
      await import("@/server/qualiopi/formateurs-independants/pieces-relances");
    return await motifRetenueRelancePiece(
      job.template,
      job.entityType,
      job.entityId,
      job.payload,
      async (cles) => {
        const etats = await lireEtatsInterrupteurs();
        return cles.every((cle) => lireDrapeauEnvoi(etats, cle));
      },
    );
  } catch {
    return "état illisible au départ — retenu par prudence";
  }
};

/**
 * Relance du dossier (F9, lot L6) : en plus du filet commun, le dossier doit être ENCORE
 * à compléter et `relances_auto` encore allumé. Un dossier envoyé entre l'enfilage et le
 * départ retient la relance. Échec fermé.
 */
const relireRelanceDossier: LecteurAuDepart = async (job) => {
  const commun = await relireFormateur(job);
  if (commun !== null) return commun;
  try {
    const etats = await lireEtatsInterrupteurs();
    // La clé mère d'abord : dossier coupé = le lien mènerait à la page neutre.
    if (!lireDrapeauEnvoi(etats, "dossier_en_ligne")) return "dossier en ligne coupé";
    if (!lireDrapeauEnvoi(etats, "relances_auto")) return "relances automatiques coupées";
    const t = await prisma.trainer.findUnique({
      where: { id: job.entityId! },
      select: { dossierStatut: true },
    });
    if (t?.dossierStatut !== "en_cours" && t?.dossierStatut !== "a_completer") {
      return "le dossier n'est plus à compléter";
    }
    return await motifReponseFormateur(job);
  } catch {
    return "état illisible au départ — retenu par prudence";
  }
};

const GABARITS_INVITATION_FORMATEUR = [
  "formateur-invitation-echange",
  "formateur-invitation-relance",
  "formateur-invitation-rattrapage",
] as const;

/** Les règles communes d'abord, puis l'état de la candidature. Échec fermé. */
const relireInvitationFormateur: LecteurAuDepart = async (job) => {
  const commun = await relireFormateur(job);
  if (commun !== null) return commun;
  if (job.entityType !== "JobApplication" || !job.entityId) {
    return "invitation formateur sans candidature liée — état invérifiable";
  }
  try {
    // Couper l'invitation (ou le suivi) retient aussi ce qui est déjà en file ou garé.
    const { lireEtatsEntree } =
      await import("@/server/qualiopi/formateurs-independants/etats-entree");
    const etats = await lireEtatsInterrupteurs();
    if (!lireDrapeauEnvoi(etats, "invitation_auto") || !(await lireEtatsEntree()).suivi_echange) {
      return "invitation automatique ou suivi de l'échange coupé";
    }
    const { motifRetenueInvitationFormateur } =
      await import("@/server/qualiopi/formateurs-independants/invitation-formateurs-faits");
    return await motifRetenueInvitationFormateur(job.entityId, job.template);
  } catch {
    return "état illisible au départ — retenu par prudence";
  }
};

/**
 * L'invitation F1 a DEUX origines, sous le même gabarit :
 * - le balayage automatique (L-INV), jugé par `relireInvitationFormateur` ;
 * - l'invitation posée À LA MAIN par « Ajouter un candidat formateur » (L0c-3), qui ne
 *   dépend que de la relecture commune — son comportement d'avant L-INV, à l'identique,
 *   quels que soient les interrupteurs de l'invitation automatique.
 *
 * L'origine se lit EN BASE, sur la candidature : `origine = console` n'est écrit que par
 * l'action de la console (le formulaire public prend le défaut `formulaire`), et le
 * balayage n'invite jamais une candidature `console`. Ni la clé d'idempotence (perdue
 * quand l'e-mail sort de la corbeille de validation), ni un champ du payload ne
 * décident. Tout ce qui n'est pas prouvé `console` passe par le lecteur strict ; une base
 * muette retient.
 */
const relireInvitationEchange: LecteurAuDepart = async (job) => {
  if (job.entityType === "JobApplication" && job.entityId) {
    let origine: string | null | undefined;
    try {
      const a = await prisma.jobApplication.findUnique({
        where: { id: job.entityId },
        select: { origine: true },
      });
      origine = a?.origine;
    } catch {
      return "état illisible au départ — retenu par prudence";
    }
    if (origine === "console") return relireFormateur(job);
  }
  return relireInvitationFormateur(job);
};

// ─────────────────────────────────────────────────────────────────────────────
// Vérification n° 2 — les relances de campagne aux formateurs, relues au départ
// ─────────────────────────────────────────────────────────────────────────────

const F18 = "formateur-contrat-relance";
const F45 = "formateur-contrat-nouvelle-version";
const F27 = "formateur-lettre-relance";
const F21 = "formateur-nda-a-transmettre";
const F61 = "formateur-bilan-fin-formation";
const F9 = "formateur-dossier-relance";
const F17 = "formateur-code-signature";

/**
 * Les gabarits qui ne partent QUE comme relance d'une campagne du registre. F45 en est une
 * à partir de sa variante 2 (la variante 1 est l'envoi de départ de la nouvelle version,
 * posé par la console). Les relances de pièces (F40, F41) ont leur propre lecteur, qui lit
 * déjà l'opposition. Cohérence avec le registre : `relecture-au-depart.relances.spec.ts`.
 */
export const GABARITS_RELANCE_DE_CAMPAGNE: ReadonlySet<string> = new Set([F9, F18, F27, F21, F61]);

const etapeDuPayload = (payload: unknown): number | undefined => {
  const e =
    payload !== null && typeof payload === "object"
      ? (payload as Record<string, unknown>).etape
      : undefined;
  return typeof e === "number" ? e : undefined;
};

/** Ce job est-il une relance de campagne (et non l'envoi de départ d'une obligation) ? */
export function estRelanceDeCampagne(gabarit: string, payload: unknown): boolean {
  if (GABARITS_RELANCE_DE_CAMPAGNE.has(gabarit)) return true;
  return gabarit === F45 && (etapeDuPayload(payload) ?? 1) >= 2;
}

const champ = (payload: unknown, cle: string): unknown =>
  payload !== null && typeof payload === "object"
    ? (payload as Record<string, unknown>)[cle]
    : undefined;

const JOUR_MS = 86_400_000;
/**
 * Sans date de départ dans le job (relance enfilée avant ce lot), toute réponse humaine de
 * ces 30 derniers jours retient : on ne sait pas à quel envoi elle répond, on s'abstient.
 */
export const REPONSE_SANS_DEPART_JOURS = 30;

/**
 * V2-P-2 — la règle du passage (`passer-campagnes.ts`, lot 8A) : une réponse HUMAINE du
 * formateur reçue APRÈS l'envoi de départ arrête la relance. Le départ est celui que le
 * passage a lu, porté par le payload. Réponses illisibles : on retient.
 */
async function motifReponseFormateur(
  job: JobAuDepart,
  maintenant: Date = new Date(),
): Promise<string | null> {
  if (job.entityType !== "Trainer" || !job.entityId) return null;
  const brut = champ(job.payload, CLE_DEPART_RELANCE);
  const lu = typeof brut === "string" ? new Date(brut) : null;
  const depart =
    lu !== null && !Number.isNaN(lu.getTime())
      ? lu
      : new Date(maintenant.getTime() - REPONSE_SANS_DEPART_JOURS * JOUR_MS);
  const reponses = await reponsesFormateurs([job.entityId], depart);
  if (reponses === null) return "réponses du formateur illisibles — retenu par prudence";
  const repondu = (reponses.get(job.entityId) ?? []).some((r) => r.getTime() > depart.getTime());
  return repondu ? "le formateur a répondu depuis l'envoi de départ" : null;
}

/** Les clés d'envoi d'une séquence, la mère d'abord : la première coupée donne le motif. */
async function motifInterrupteurs(cles: readonly CleEnvoi[]): Promise<string | null> {
  const etats = await lireEtatsInterrupteurs();
  for (const cle of cles) {
    if (!lireDrapeauEnvoi(etats, cle)) return `interrupteur « ${cle} » coupé`;
  }
  return null;
}

/**
 * L'état du contrat-cadre visé par une relance F18 / F45 : la pièce du LIEN porté par le
 * job (le jeton relu en base) ; à défaut de lien, le dernier contrat de la fiche. Aucune
 * pièce : rien à affirmer (`inconnu`) — la relance n'est pas retenue sur ce point.
 */
async function etatDuContrat(
  job: JobAuDepart,
): Promise<"a-signer" | "signe" | "plus-a-signer" | "annule" | "inconnu"> {
  const ligne = await ligneDuLien(champ(job.payload, "lien"));
  const select = {
    annuleeAt: true,
    statutSignature: true,
    signatures: { where: { revokedAt: null, partie: "sous_traitant" }, select: { id: true } },
  } as const;
  const doc =
    ligne !== null
      ? await prisma.documentGenere.findUnique({ where: { id: ligne.documentGenereId }, select })
      : await prisma.documentGenere.findFirst({
          where: {
            trainerId: job.entityId!,
            type: "contrat_sous_traitance",
            sousTraitantId: null,
          },
          orderBy: { createdAt: "desc" },
          select,
        });
  if (doc === null) return "inconnu";
  if (doc.annuleeAt !== null) return "annule";
  if (doc.signatures.length > 0 || doc.statutSignature === "signee") return "signe";
  if (doc.statutSignature !== "en_attente" && doc.statutSignature !== "partielle") {
    return "plus-a-signer";
  }
  return "a-signer";
}

/**
 * F18 et F45 : la relance retenue alors que le contrat reste à signer rend au formateur le
 * lien qu'il avait (V2-P-6) — le lien neuf qu'elle portait ne lui parviendra pas.
 */
async function rendreLienSiEncoreASigner(job: JobAuDepart): Promise<void> {
  try {
    if (job.entityType !== "Trainer" || !job.entityId) return;
    if ((await etatDuContrat(job)) !== "a-signer") return;
    const t = await prisma.trainer.findUnique({
      where: { id: job.entityId },
      select: { finCollaborationAt: true },
    });
    if (t === null || t.finCollaborationAt !== null) return;
    await rendreLienPrecedent(champ(job.payload, "lien"), "revoquer");
  } catch {
    // Best-effort : la relance est retenue de toute façon.
  }
}

/** F18 (relance du contrat) et F45 (nouvelle version : envoi de départ et relances). */
const motifRelanceContrat = async (job: JobAuDepart): Promise<string | null> => {
  const commun = await relireFormateur(job);
  if (commun !== null) return commun;
  const relance = estRelanceDeCampagne(job.template, job.payload);
  try {
    // V2-P-3 / V2-P-5 : la nouvelle version a sa propre clé (registre des signatures).
    if (job.template === F45 && !(await interrupteurAllume("nouvelle_version_contrat"))) {
      return "interrupteur « nouvelle_version_contrat » coupé";
    }
    if (relance) {
      const coupe = await motifInterrupteurs(["dossier_en_ligne", "relances_auto"]);
      if (coupe !== null) return coupe;
    }
    // V2-P-1 : l'objet de la relance est atteint.
    const etat = await etatDuContrat(job);
    if (etat === "signe") return "le contrat est déjà signé";
    if (etat === "annule") return "le contrat a été annulé";
    if (etat === "plus-a-signer") return "le contrat n'est plus à signer";
    return relance ? await motifReponseFormateur(job) : null;
  } catch {
    return "état illisible au départ — retenu par prudence";
  }
};

const relireRelanceContrat: LecteurAuDepart = async (job) => {
  const motif = await motifRelanceContrat(job);
  if (motif !== null) await rendreLienSiEncoreASigner(job);
  return motif;
};

/** L'identifiant de la lettre d'un lien `…?lettre=<id>`, ou `null`. */
function lettreDuLien(lien: unknown): string | null {
  if (typeof lien !== "string") return null;
  try {
    return new URL(lien).searchParams.get("lettre");
  } catch {
    return null;
  }
}

/** F27 : `contrat_auto` (mère) et `lettre_auto` ; lettre signée, annulée, mission commencée. */
const relireRelanceLettre: LecteurAuDepart = async (job) => {
  const commun = await relireFormateur(job);
  if (commun !== null) return commun;
  try {
    const coupe = await motifInterrupteurs(["contrat_auto", "lettre_auto"]);
    if (coupe !== null) return coupe;
    const lettreId = lettreDuLien(champ(job.payload, "lien"));
    if (lettreId !== null) {
      const doc = await prisma.documentGenere.findUnique({
        where: { id: lettreId },
        select: {
          annuleeAt: true,
          statutSignature: true,
          signatures: { where: { revokedAt: null, partie: "formateur" }, select: { id: true } },
        },
      });
      if (doc === null || doc.annuleeAt !== null) return "la lettre de mission a été annulée";
      if (doc.signatures.length > 0 || doc.statutSignature === "signee") {
        return "la lettre de mission est déjà signée";
      }
      // « Rien après le début de la mission. »
      const mission = await prisma.missionFormateur.findFirst({
        where: { lettreMissionId: lettreId, trainerId: job.entityId! },
        select: { session: { select: { dateDebut: true, statut: true } } },
      });
      // Le passage n'écrit que pour une session « planifiée » : annulée ou reportée pendant
      // l'attente, la relance n'a plus d'objet (relecture de la PR #1550, non bloquant 1).
      if (mission?.session && mission.session.statut !== "planifiee") {
        return "la session n'est plus planifiée";
      }
      if (mission?.session && mission.session.dateDebut.getTime() <= Date.now()) {
        return "la mission a commencé";
      }
    }
    return await motifReponseFormateur(job);
  } catch {
    return "état illisible au départ — retenu par prudence";
  }
};

/** F21 : `dossier_en_ligne` (mère) et `relances_auto` ; numéro transmis. */
const relireRelanceNda: LecteurAuDepart = async (job) => {
  const commun = await relireFormateur(job);
  if (commun !== null) return commun;
  try {
    const coupe = await motifInterrupteurs(["dossier_en_ligne", "relances_auto"]);
    if (coupe !== null) return coupe;
    const t = await prisma.trainer.findUnique({
      where: { id: job.entityId! },
      select: { sousTraitantNda: true },
    });
    if (!ndaEstEnCours(t?.sousTraitantNda ?? null)) {
      return "le numéro de déclaration d'activité n'est plus « en cours »";
    }
    return await motifReponseFormateur(job);
  } catch {
    return "état illisible au départ — retenu par prudence";
  }
};

/** La session d'un lien `…/sessions/<id>#…`, ou `null`. */
function sessionDuLien(lien: unknown): string | null {
  if (typeof lien !== "string") return null;
  try {
    const morceaux = new URL(lien).pathname.split("/").filter(Boolean);
    const i = morceaux.lastIndexOf("sessions");
    return i >= 0 && morceaux[i + 1] ? decodeURIComponent(morceaux[i + 1] as string) : null;
  } catch {
    return null;
  }
}

/** F61 : `signature.bilan_fin_formation` ; bilan terminé ou « payer quand même ». */
const relireRelanceBilan: LecteurAuDepart = async (job) => {
  const commun = await relireFormateur(job);
  if (commun !== null) return commun;
  try {
    if (!(await interrupteurAllume("bilan_fin_formation"))) {
      return "interrupteur « bilan_fin_formation » coupé";
    }
    const sessionId = sessionDuLien(champ(job.payload, "lien"));
    if (sessionId !== null) {
      const b = await prisma.bilanFinFormation.findUnique({
        where: { sessionId_trainerId: { sessionId, trainerId: job.entityId! } },
        select: { termineAt: true, payerQuandMemeAt: true },
      });
      if (b?.termineAt != null) return "le bilan de fin de formation est déjà remis";
      if (b?.payerQuandMemeAt != null) return "« payer quand même » a été décidé";
    }
    return await motifReponseFormateur(job);
  } catch {
    return "état illisible au départ — retenu par prudence";
  }
};

/**
 * F17 (V2-P-7) : le code doit être encore VIVANT au départ — ni utilisé, ni remplacé, ni
 * expiré. Sinon il ne part pas : le formateur en redemande un (message d'écran inchangé).
 */
const relireCodeSignature: LecteurAuDepart = async (job) => {
  const commun = await relireFormateur(job);
  if (commun !== null) return commun;
  try {
    const maintenant = new Date();
    const id = champ(job.payload, CLE_CODE_SIGNATURE);
    const select = { expiresAt: true, utiliseAt: true, invalideAt: true } as const;
    let code: { expiresAt: Date; utiliseAt: Date | null; invalideAt: Date | null } | null;
    if (typeof id === "string") {
      code = await prisma.documentSignatureCode.findUnique({ where: { id }, select });
    } else {
      // Code enfilé avant ce lot : le dernier code émis pour les pièces de la fiche.
      const pieces = await prisma.documentGenere.findMany({
        where: { trainerId: job.entityId!, type: "contrat_sous_traitance" },
        select: { id: true },
      });
      code = await prisma.documentSignatureCode.findFirst({
        where: { documentGenereId: { in: pieces.map((p) => p.id) }, partie: "sous_traitant" },
        orderBy: { createdAt: "desc" },
        select,
      });
    }
    if (code === null) return "code de signature introuvable";
    if (code.utiliseAt !== null) return "le code de signature a déjà servi";
    if (code.invalideAt !== null) return "le code de signature a été remplacé";
    if (code.expiresAt.getTime() <= maintenant.getTime()) return "le code de signature a expiré";
    return null;
  } catch {
    return "état illisible au départ — retenu par prudence";
  }
};

/**
 * Code de signature d'un DEVIS (lot 4 bis) : même règle que F17 — le code doit être encore VIVANT au
 * départ (ni utilisé, ni remplacé, ni expiré, ni pièce bloquée), sinon l'e-mail ne part pas. Pas de
 * fiche formateur ici : la ligne du code est la seule source. Sans identifiant, on retient.
 */
const relireCodeDevis: LecteurAuDepart = async (job) => {
  try {
    const id = champ(job.payload, CLE_CODE_SIGNATURE);
    if (typeof id !== "string") return "ligne du code absente — retenu par prudence";
    const code = await prisma.documentSignatureCode.findUnique({
      where: { id },
      select: {
        expiresAt: true,
        utiliseAt: true,
        invalideAt: true,
        documentGenereId: true,
        partie: true,
      },
    });
    if (code === null) return "code de signature introuvable";
    if (code.utiliseAt !== null) return "le code de signature a déjà servi";
    if (code.invalideAt !== null) return "le code de signature a été remplacé";
    if (code.expiresAt.getTime() <= Date.now()) return "le code de signature a expiré";
    // Pièce BLOQUÉE (cinq échecs sur un code, ou plafond cumulé) : aucun code n'est accepté, donc
    // un e-mail qui en porterait un n'a plus d'objet — et relancerait l'attaquant.
    const maintenant = new Date();
    const bloque = await prisma.documentSignatureCode.findFirst({
      where: {
        documentGenereId: code.documentGenereId,
        partie: code.partie,
        bloqueJusquA: { gt: maintenant },
      },
      select: { id: true },
    });
    if (bloque !== null) return "la saisie du code est bloquée";
    if ((await blocageCumule(code.documentGenereId, code.partie, maintenant)) !== null) {
      return "la saisie du code est bloquée";
    }
    return null;
  } catch {
    return "état illisible au départ — retenu par prudence";
  }
};

const FORME_NUMERO_DEVIS = /^[A-Za-z0-9._-]{1,40}$/;

/** Alerte interne : une relance munie de son lien disparaît parce que son devis est introuvable. */
function alerterRelanceSansDevis(payload: unknown): void {
  const corps =
    payload !== null && typeof payload === "object" && !Array.isArray(payload)
      ? (payload as Record<string, unknown>)
      : {};
  const n = corps.numero;
  const numero = typeof n === "string" && FORME_NUMERO_DEVIS.test(n) ? `Devis ${n}` : "Un devis";
  // La phrase sur le lien n'est vraie que si la relance en portait un : jamais d'URL ni de jeton ici.
  const portaitUnLien =
    (corps.lienSignatureALEnvoi !== undefined && corps.lienSignatureALEnvoi !== null) ||
    (typeof corps.signatureUrl === "string" && corps.signatureUrl.length > 0);
  const texte = portaitUnLien
    ? `${numero} : e-mail de relance NON envoyé, devis introuvable ou non lié au départ. L'ancien lien du client a été révoqué et le lien neuf n'a été remis à personne : renvoyez le devis depuis sa fiche.`
    : `${numero} : relance non envoyée : devis introuvable.`;
  try {
    capturerMessage(texte, {
      level: "error",
      tags: { action: "relanceDevisSansDevisAuDepart" },
    });
  } catch {
    // Une alerte qui échoue ne change pas l'issue.
  }
  sendTelegram({ tag: "AUTO", body: `🔴 ${texte}` }).catch(() => {});
}

/**
 * Le lien de signature porté par la relance est-il encore vivant ? Lecture seule, par l'empreinte du
 * jeton. ⛔ Ni le lien ni le jeton ne sortent d'ici : motif fixe, aucun journal. Sans lien de
 * signature lisible (devis classique, adresse inattendue) : rien à dire, la garde au rendu juge.
 */
async function motifLienDeRelanceMort(payload: unknown, maintenant: Date): Promise<string | null> {
  const jeton = jetonDuLienSignature(champ(payload, "signatureUrl"));
  if (jeton === null) return null;
  const ligne = await prisma.documentSignatureToken.findUnique({
    where: { tokenHash: empreinteJeton(jeton) },
    select: { revokedAt: true, expiresAt: true, usedAt: true },
  });
  if (ligne === null) return "le lien de signature de cette relance est inconnu";
  if (ligne.revokedAt !== null) return "le lien de signature de cette relance a été révoqué";
  if (ligne.usedAt !== null) return "le lien de signature de cette relance a déjà servi";
  if (ligne.expiresAt.getTime() <= maintenant.getTime()) {
    return "le lien de signature de cette relance a expiré";
  }
  return null;
}

/**
 * Relance de devis (B3) : la relance est-elle encore utile AU DÉPART ? Même module que
 * l'approbation (`motifRelanceDevisSansObjet`) : signé, refusé, accepté, périmé, remplacé, remis
 * en main propre → retenue SILENCIEUSE (légitime).
 * Une ERREUR de lecture n'est PAS une retenue : elle remonte (`echecAuDepart` : nouveaux essais,
 * puis journal clos en échec), car le jeton neuf a déjà révoqué l'ancien lien. Un devis
 * introuvable / non lié retient ET lève une alerte (jamais de jeton, d'adresse ni de nom).
 */
const relireRelanceDevisClient: LecteurAuDepart = async (job) => {
  if (job.entityType !== "Devis" || !job.entityId) {
    alerterRelanceSansDevis(job.payload);
    return "devis non lié à la relance — retenu par prudence";
  }
  const maintenant = new Date();
  const motif = await motifRelanceDevisSansObjet(prisma, job.entityId, maintenant);
  if (motif === MOTIF_RELANCE_DEVIS_INTROUVABLE) alerterRelanceSansDevis(job.payload);
  if (motif !== null) return motif;
  // Délai demandé par le client entre l'approbation et l'envoi.
  const fin = (await delaisClientActifs(prisma, maintenant, [job.entityId])).get(job.entityId);
  if (fin !== undefined) return messageDelaiClientRelanceRefusee(fin);
  return motifLienDeRelanceMort(job.payload, maintenant);
};

// ─────────────────────────────────────────────────────────────────────────────
// Règle « appel réel » (lot S3) — gabarits de `emetteurs-appel.ts`, relus au départ.
//
// 🔴 ÉCHEC OUVERT INTERDIT, ÉCHEC FERMÉ SILENCIEUX AUSSI : une lecture qui ÉCHOUE LÈVE (le job est réessayé et
// l'échec se voit au journal) ; elle ne rend jamais un motif de retenue, qui clorait l'envoi « annulé » sans
// bruit, et ne laisse jamais partir non plus. Ces lecteurs n'ont donc AUCUN try/catch (à la différence des
// formateurs plus haut). Un motif de retenue = un ÉTAT lu et vrai (offre prise, délai fini, opposition…).
// Une charge inconnue ou ancienne (pas de `v: 1`, pas d'identifiant) lève aussi : pas de gabarit de repli.
// Les noms viennent de `demande-appel-noms.ts` (module pur) : aucun nom recopié ici.
// ─────────────────────────────────────────────────────────────────────────────

const UUID_APPEL = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function chargeInconnue(job: JobAuDepart, motif: string): never {
  throw new Error(`gabarit « ${job.template} » : charge inconnue ou ancienne (${motif})`);
}

/** Charge `v: 1` et identifiant de la demande ; sinon échec franc. */
function chargeAppel(job: JobAuDepart): { demandeId: string; limiteAt: Date | null } {
  const p = (job.payload ?? {}) as Record<string, unknown>;
  if (p["v"] !== VERSION_CHARGE_APPEL) chargeInconnue(job, "version absente ou différente");
  const demandeId = p["demandeId"];
  if (typeof demandeId !== "string" || !UUID_APPEL.test(demandeId)) {
    chargeInconnue(job, "demande absente");
  }
  const brut = p["limiteAt"];
  const limite = typeof brut === "string" ? new Date(brut) : null;
  return {
    demandeId,
    limiteAt: limite !== null && !Number.isNaN(limite.getTime()) ? limite : null,
  };
}

/** Une adresse opposée aux e-mails : lecture SANS repli (une base muette lève). */
async function adresseOpposee(job: JobAuDepart): Promise<boolean> {
  const empreinte = job.to ? hashEmailForLookup(job.to) : null;
  if (empreinte === null)
    throw new Error(`gabarit « ${job.template} » : destinataire invérifiable`);
  const o = await prisma.emailOpposition.findUnique({
    where: { emailHash: empreinte },
    select: { id: true },
  });
  return o !== null;
}

/**
 * Réception « appel » hors service (`receptionAppelEnService` : `equipe.garde_demandes` ET `equipe.appel_reception`).
 * Elle ne retient que si AUCUNE offre n'est posée : une offre déjà posée garde ses e-mails si l'un des deux
 * interrupteurs est éteint ensuite. Une lecture qui échoue lève (réessai), jamais un arrêt silencieux.
 */
async function motifReceptionHorsService(demandeId: string): Promise<string | null> {
  if (await receptionAppelEnService(prisma as never)) return null;
  const d = await demandeAppel(demandeId);
  if (d !== null && offreDejaPosee(d)) return null;
  return "interrupteur « equipe.garde_demandes » ou « equipe.appel_reception » éteint, aucune offre posée";
}

/**
 * E-mails de suivi (A2, A10a, A10b) : l'interrupteur `equipe.e_mails_demande_appel` est relu au départ, car un e-mail
 * en file ou garé en corbeille peut partir bien après l'extinction. Lecture SANS repli : une base muette lève.
 */
async function motifSuiviEteint(): Promise<string | null> {
  return (await interrupteurAllumeOuLeve(prisma as never, CLES_EQUIPE.emailsDemandeAppel))
    ? null
    : "interrupteur « equipe.e_mails_demande_appel » éteint";
}

/** A8 « l'entreprise vous a répondu » : son interrupteur propre, relu au départ, SANS repli (base muette : lève). */
async function motifReponseEteinte(): Promise<string | null> {
  return (await interrupteurAllumeOuLeve(prisma as never, CLES_EQUIPE.emailReponseClient))
    ? null
    : "interrupteur « equipe.e_mail_reponse_client » éteint";
}

/**
 * Communs à A1 → A9 : réception « appel » en service (ou offre déjà posée), apporteur non opposé, apporteur actif
 * (contrat signé, ni résilié ni effacé, ni retrait). Rend le motif, ou `null`.
 */
async function motifCommunAppelApporteur(
  job: JobAuDepart,
  demandeId: string,
  /** A9 seulement : l'annonce d'un fait acquis ne dépend pas de l'interrupteur ; tous les autres contrôles restent. */
  sansInterrupteur = false,
): Promise<string | null> {
  if (job.entityType !== "ApporteurReseau" || !job.entityId || !UUID_APPEL.test(job.entityId)) {
    chargeInconnue(job, "apporteur absent");
  }
  if (!sansInterrupteur) {
    const horsService = await motifReceptionHorsService(demandeId);
    if (horsService !== null) return horsService;
  }
  if (await adresseOpposee(job)) return "l'apporteur s'est opposé aux e-mails";
  return motifApporteurInactif(job.entityId);
}

/**
 * Apporteur actif : contrat signé, ni résilié ni effacé, ni retrait. Rend le motif, ou `null`.
 * Le PRÉAVIS de résiliation ne retient PAS un e-mail d'appel : l'avenant d'appel continue de s'appliquer pendant le
 * préavis (article 15.5 de l'avenant) et une offre peut être posée ; la fin effective du contrat (`resilieAt`,
 * `statut`) retient toujours. Sert aux e-mails d'appel et aux trois e-mails de réservation (pendant le préavis, la
 * réservation court toujours : la résiliation ne ramène son terme qu'à son exécution).
 */
async function motifApporteurInactif(apporteurId: string): Promise<string | null> {
  const a = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: { statut: true, resilieAt: true, effaceLe: true },
  });
  if (a === null || a.statut !== "signe" || a.resilieAt || a.effaceLe) {
    return "l'apporteur n'est plus actif";
  }
  if (await aUnRetrait(apporteurId)) return "l'apporteur n'est plus actif (retrait)";
  return null;
}

const SELECTION_DEMANDE_APPEL = {
  apporteurId: true,
  appelEtat: true,
  appelJusquAt: true,
  appelContactId: true,
  appelPrisAt: true,
  gardeJusquAt: true,
  repriseAt: true,
  affectation: true,
} as const;

async function demandeAppel(demandeId: string) {
  return prisma.teamMemberDemande.findUnique({
    where: { id: demandeId },
    select: SELECTION_DEMANDE_APPEL,
  });
}

type LigneDemande = NonNullable<Awaited<ReturnType<typeof demandeAppel>>>;

/** La ligne et ce que porte le job, pour la règle partagée (`motif-retenue-appel.ts`). */
function ligneDuJob(d: LigneDemande, job: JobAuDepart, limiteAt: Date | null): LigneRegleAppel {
  return { ...d, apporteurAttendu: job.entityId ?? null, limiteCharge: limiteAt };
}

/** Étape propre à chaque gabarit, après les contrôles communs. `limiteAt` : celle de la charge. */
type ReglePropre = (
  d: LigneDemande,
  ctx: { job: JobAuDepart; demandeId: string; limiteAt: Date | null; maintenant: Date },
) => Promise<string | null> | string | null;

/** Règle lue dans la ligne seule : celle du module pur, partagée avec le rattrapage. */
const reglePartagee: ReglePropre = (d, { job, limiteAt, maintenant }) =>
  motifRetenueAppel(job.template, ligneDuJob(d, job, limiteAt), maintenant);

/** A2 : interrupteur des e-mails de suivi, puis la règle partagée. */
const regleRappelOffre: ReglePropre = async (d, ctx) =>
  (await motifSuiviEteint()) ?? reglePartagee(d, ctx);

/** A8 : son interrupteur, puis la règle partagée. */
const regleReponse: ReglePropre = async (d, ctx) =>
  (await motifReponseEteinte()) ?? reglePartagee(d, ctx);

const reglesDelaiFini: ReglePropre = async (d, ctx) => {
  const motif = reglePartagee(d, ctx);
  if (motif !== null) return motif;
  const forcee = await prisma.apporteurAffectationForcee.findFirst({
    where: { demandeId: ctx.demandeId, apporteurId: ctx.job.entityId! },
    select: { id: true },
  });
  return forcee !== null ? MOTIF_ATTRIBUEE_PAR_AXION : null;
};

function lecteurApporteurAppel(
  regle: ReglePropre,
  options: { sansInterrupteur?: boolean } = {},
): LecteurAuDepart {
  return async (job) => {
    const { demandeId, limiteAt } = chargeAppel(job);
    const commun = await motifCommunAppelApporteur(
      job,
      demandeId,
      options.sansInterrupteur === true,
    );
    if (commun !== null) return commun;
    const d = await demandeAppel(demandeId);
    if (d === null) return "la demande n'existe plus";
    return regle(d, { job, demandeId, limiteAt, maintenant: new Date() });
  };
}

/**
 * A10a et A10b : interrupteur des e-mails de suivi allumé, apporteur non opposé et actif, ligne du journal présente.
 * La question (A10a) est retenue si la ligne est déjà tranchée ; un examen seulement ouvert ne l'est pas.
 */
function lecteurDeclaration(options: { retenirSiTranchee: boolean }): LecteurAuDepart {
  return async (job) => {
    chargeAppel(job);
    const id = (job.payload as Record<string, unknown>)["appelId"];
    if (typeof id !== "string" || !UUID_APPEL.test(id)) {
      chargeInconnue(job, "ligne du journal absente");
    }
    if (job.entityType !== "ApporteurReseau" || !job.entityId || !UUID_APPEL.test(job.entityId)) {
      chargeInconnue(job, "apporteur absent");
    }
    const eteint = await motifSuiviEteint();
    if (eteint !== null) return eteint;
    if (await adresseOpposee(job)) return "l'apporteur s'est opposé aux e-mails";
    const inactif = await motifApporteurInactif(job.entityId);
    if (inactif !== null) return inactif;
    const ligne = await prisma.teamMemberDemandeAppel.findUnique({
      where: { id },
      select: { controle: true, controleAt: true },
    });
    if (ligne === null) return "la ligne du journal n'existe plus";
    return options.retenirSiTranchee && declarationTranchee(ligne)
      ? "la ligne est déjà tranchée"
      : null;
  };
}

/**
 * C2 (client) : interrupteur éteint, client opposé, contact déclaré, délai fini, demande reprise, essai qui n'est plus en
 * cours, ou apporteur chargé de la demande qui n'est plus actif.
 */
const relireClientEssai: LecteurAuDepart = async (job) => {
  const { demandeId, limiteAt } = chargeAppel(job);
  const horsService = await motifReceptionHorsService(demandeId);
  if (horsService !== null) return horsService;
  if (await adresseOpposee(job)) return "le client s'est opposé aux sollicitations";
  const d = await demandeAppel(demandeId);
  if (d === null) return "la demande n'existe plus";
  const motif = motifRetenueAppel(job.template, ligneDuJob(d, job, limiteAt), new Date());
  if (motif !== null) return motif;
  return motifApporteurInactif(d.apporteurId!);
};

/**
 * Annonce d'une demande reçue par la page d'un collaborateur et rappel de garde : retenus si Axion-IA.com a repris la
 * demande entre la mise en file et l'envoi (réessai, e-mail garé). Une charge sans identifiant de demande part comme avant.
 * `annonce` : l'annonce PRÉVUE pour partir après la reprise (sans régime, ou « informé sans boutons ») n'est jamais
 * retenue ; l'offre de garde (`gardeJusqu`) et l'annonce « coordonnées dans votre espace » le sont.
 */
function lecteurReprise(options: { annonce: boolean }): LecteurAuDepart {
  return async (job) => {
    const p = (job.payload ?? {}) as Record<string, unknown>;
    // L'annonce qui renvoie vers l'espace (« coordonnées dans votre espace ») n'a plus d'objet une fois la demande
    // reprise ou terminée : l'espace n'y montre plus de coordonnées. Les autres versions de l'annonce partent comme avant.
    const annonceEspace = p["avecCoordonnees"] === true && p["repriseGarde"] !== true;
    if (options.annonce && typeof p["gardeJusqu"] !== "string" && !annonceEspace) return null;
    const id = p["demandeId"];
    if (typeof id !== "string" || !UUID_APPEL.test(id)) return null;
    const d = await prisma.teamMemberDemande.findUnique({
      where: { id },
    });
    if (d?.repriseAt) return "la demande a été reprise par Axion-IA.com";
    if (options.annonce && d && demandeTerminee(d, new Date())) return "la demande est terminée";
    return null;
  };
}

/**
 * L5d — « la session a changé », garé en corbeille : relu au départ. Retenu si la session n'est
 * plus dans l'état annoncé (`etat`) ou contredit `cas`, si une inscription citée n'est plus
 * active à cette session (et, pour l'entreprise, chez la même entreprise), ou si l'adresse
 * visée (`to`) n'est plus celle du stagiaire ou du contact de l'entreprise (`contactEmail`).
 *
 * Contrat de l'émetteur, variante entreprise : `stagiaires` = un « prénom nom » par
 * inscription, sans doublon d'inscription. Un stagiaire qui a demandé l'effacement n'est pas
 * nommé : l'e-mail est retenu pour relecture humaine (la marque est seulement lue).
 *
 * Aucun `try/catch` : une base muette LÈVE (rien ne part, réessai). Une charge incomplète lève
 * aussi : on ne sait pas vérifier, donc on ne laisse pas partir. Motifs sans nom ni adresse.
 */
const relireSessionChangement: LecteurAuDepart = async (job) => {
  const p = (job.payload ?? {}) as Record<string, unknown>;
  const { cas, sessionId, etat, inscriptions, entrepriseId, stagiaires } = p;
  const destinataire = adresseComparable(job.to);
  const entreprise = job.template === "session-changement-entreprise";
  if (typeof sessionId !== "string" || typeof etat !== "string") {
    chargeInconnue(job, "session ou état absent");
  }
  if (
    !Array.isArray(inscriptions) ||
    inscriptions.length === 0 ||
    !inscriptions.every((i): i is string => typeof i === "string")
  ) {
    chargeInconnue(job, "inscriptions absentes");
  }
  if (destinataire === "") chargeInconnue(job, "destinataire absent");
  if (new Set(inscriptions).size !== inscriptions.length) {
    chargeInconnue(job, "inscription en double");
  }
  let nomsAnnonces: string[] = [];
  if (entreprise) {
    if (typeof entrepriseId !== "string") chargeInconnue(job, "entreprise absente");
    if (
      !Array.isArray(stagiaires) ||
      !stagiaires.every((n): n is string => typeof n === "string" && n.trim() !== "")
    ) {
      chargeInconnue(job, "stagiaires absents ou non conformes");
    }
    // Un nom par inscription vérifiée : un nom de plus ne serait relu par rien.
    if (stagiaires.length !== inscriptions.length) {
      chargeInconnue(job, "stagiaires et inscriptions en désaccord");
    }
    nomsAnnonces = stagiaires;
  } else if (inscriptions.length !== 1) {
    chargeInconnue(job, "une seule inscription attendue");
  }

  const session = await prisma.trainingSession.findUnique({
    where: { id: sessionId },
    select: { ...SELECTION_ETAT_ANNONCE, interEntreprises: true, clientId: true },
  });
  if (session === null) return "la session n'existe plus";
  if (empreinteEtatSession(session) !== etat) return "la session a changé depuis la préparation";
  if ((cas === "annulation") !== (session.statut === "annulee")) {
    return "le changement annoncé ne correspond pas au statut de la session";
  }

  const lues = await prisma.enrollment.findMany({
    where: { id: { in: inscriptions } },
    select: {
      sessionId: true,
      statut: true,
      clientId: true,
      trainee: { select: { deletedAt: true, email: true, prenom: true, nom: true } },
    },
  });
  const toujoursLa =
    lues.length === inscriptions.length &&
    lues.every(
      (i) =>
        i.sessionId === sessionId &&
        estInscriptionActive(i.statut) &&
        i.trainee.deletedAt === null &&
        (!entreprise || payeurDe({ clientId: i.clientId, session }) === entrepriseId),
    );
  if (!toujoursLa) return "une inscription citée n'est plus à cette session";

  const adresse =
    typeof entrepriseId === "string" && entreprise
      ? (
          await prisma.client.findUnique({
            where: { id: entrepriseId },
            select: { contactEmail: true },
          })
        )?.contactEmail
      : lues[0]?.trainee.email;
  if (adresseComparable(decryptPii(adresse)) !== destinataire) {
    return "l'adresse du destinataire a changé";
  }
  if (!entreprise) return null; // la marque du destinataire est relue par `verdictAvantEnvoi`

  if (
    !memesNoms(
      nomsAnnonces,
      lues.map((i) => `${i.trainee.prenom} ${i.trainee.nom}`),
    )
  ) {
    return "le nom d'un stagiaire cité ne correspond plus aux inscriptions";
  }
  for (const i of lues) {
    if ((await dateDeMiseAEcart(i.trainee.email, job.template)) !== null) {
      return "un stagiaire cité a demandé l'effacement de ses données";
    }
  }
  return null;
};

/** Sans espaces ni casse ; chaîne vide si l'adresse manque. */
function adresseComparable(adresse: string | null | undefined): string {
  return (adresse ?? "").replace(/\s+/g, "").toLowerCase();
}

function memesNoms(annonces: readonly string[], lus: readonly string[]): boolean {
  const trier = (noms: readonly string[]) => JSON.stringify(noms.map((n) => n.trim()).sort());
  return trier(annonces) === trier(lus);
}

/**
 * Les trois e-mails de RÉSERVATION à l'apporteur (accusé, point des 10 jours, fin) : l'émetteur
 * (`emails-reservation.ts`) a lu l'état À LA MISE EN FILE ; il est relu ici, avec ses règles. Retenu :
 * interrupteur `APPORTEURS_DECLARATION_EMAILS_ENABLED` éteint ; présentation disparue, ou dans un autre
 * statut que celui qu'annonce l'e-mail (écartée, validée, terminée) ; apporteur inactif (le préavis ne
 * retient pas : la réservation court toujours) ; réservation disparue ; rendez-vous pris (point et fin) ;
 * fin non écrite (fin) ; date annoncée différente de celle de la base. Le point des 10 jours l'est aussi
 * quand un rendez-vous est proposé (même lecture que l'émetteur) ou que le terme est passé ; en retard
 * mais avant le terme, il part : son texte annonce la date, aucun nombre de jours.
 *
 * L'identifiant de la présentation et la date sont déjà dans la charge des jobs en file : un champ
 * absent ne prouve rien, le contrôle qui le lit est sauté. Une lecture qui échoue LÈVE (nouvel essai).
 */
function lecteurReservation(o: {
  statut: "reservee" | "terminee";
  champDate: "dateFin" | "dateTerme";
  sansRendezVous: boolean;
  /** Point des 10 jours seul : propositions de rendez-vous et terme passé. */
  rappel?: boolean;
}): LecteurAuDepart {
  return async (job) => {
    if (!emailsReservationActifs()) {
      return "e-mails de réservation éteints (APPORTEURS_DECLARATION_EMAILS_ENABLED)";
    }
    if (job.entityType !== "PresentationEntreprise" || !job.entityId) return null;
    const p = await prisma.presentationEntreprise.findUnique({
      where: { id: job.entityId },
      select: { statut: true, apporteurId: true },
    });
    if (p === null) return "la présentation n'existe plus";
    if (p.statut !== o.statut) {
      return `la présentation a changé d'état (${p.statut})`;
    }
    const inactif = await motifApporteurInactif(p.apporteurId);
    if (inactif !== null) return inactif;
    const r = await prisma.presentationReservation.findUnique({
      where: { presentationId: job.entityId },
      select: { reserveeJusquAt: true, rendezVousPrisAt: true, echueAt: true },
    });
    if (r === null) return "la réservation n'existe plus";
    if (o.sansRendezVous && r.rendezVousPrisAt) return "un rendez-vous a été pris";
    if (o.statut === "terminee" && !r.echueAt) return "la réservation n'est plus terminée";
    const annoncee = (job.payload as Record<string, unknown> | null | undefined)?.[o.champDate];
    if (typeof annoncee === "string" && annoncee !== dateEnClairParis(r.reserveeJusquAt)) {
      return "le terme de la réservation a changé";
    }
    if (o.rappel) {
      const maintenant = new Date();
      if (r.reserveeJusquAt.getTime() <= maintenant.getTime()) {
        return "le terme de la réservation est passé";
      }
      if ((await lirePropositionsOuvertes(job.entityId, maintenant)).length > 0) {
        return "un rendez-vous est proposé";
      }
    }
    return null;
  };
}

/**
 * E-mail de facture ou relance d'impayé, garé ou retardé : la demande d'argent est relue au départ
 * (délai du devis lié). Un avoir ne réclame rien. Base muette : l'erreur remonte, rien ne part.
 */
const relireDemandeDArgent: LecteurAuDepart = async (job) => {
  if (job.entityType !== "FactureFormation" || !job.entityId) return null;
  const facture = await prisma.factureFormation.findUnique({
    where: { id: job.entityId },
    select: { avoirDeId: true, ...SELECT_LIENS_DEVIS_FACTURE },
  });
  if (facture === null || facture.avoirDeId !== null) return null;
  const refus = await refusPaiementFacture(facture);
  return refus === null ? null : refus.message;
};

/** Le registre : gabarit → lecteur d'état. */
export const RELECTURES_AU_DEPART: ReadonlyMap<string, LecteurAuDepart> = new Map<
  string,
  LecteurAuDepart
>([
  [GABARIT_RELANCE_INVITATION, relireRelanceInvitationApporteur],
  ...GABARITS_FORMATEUR_INDEPENDANT.map((g): [string, LecteurAuDepart] => [
    g,
    GABARITS_RELANCE_PIECE.has(g) ? relireRelancePiece : relireFormateur,
  ]),
  // L6 : la relance du dossier remplace le lecteur commun (elle l'appelle d'abord).
  ["formateur-dossier-relance", relireRelanceDossier],
  // L-INV : l'invitation, ses rappels et le rattrapage relisent EN PLUS la candidature
  // (réservé, répondu, décidé, fiche ouverte) — la dernière entrée d'une clé l'emporte.
  // F1 : l'invitation posée à la main par la console garde la relecture commune.
  ...GABARITS_INVITATION_FORMATEUR.map((g): [string, LecteurAuDepart] => [
    g,
    g === "formateur-invitation-echange" ? relireInvitationEchange : relireInvitationFormateur,
  ]),
  // Vérification n° 2 : chaque relance de campagne relit ses interrupteurs, son objet, la
  // réponse du formateur et l'opposition ; F17 relit l'échéance de son code.
  [F18, relireRelanceContrat],
  [F45, relireRelanceContrat],
  [F27, relireRelanceLettre],
  [F21, relireRelanceNda],
  [F61, relireRelanceBilan],
  [F17, relireCodeSignature],
  ["apporteur-page-invitation", relireInvitationPageRang0],
  ["devis-code-signature", relireCodeDevis],
  // L5f : la copie de convocation groupée (le même gabarit, chez le stagiaire, n'est pas relu).
  ["qualiopi-convocation", relireCopieConvocation],
  ["relance-devis-client", relireRelanceDevisClient],
  ["facture-envoi", relireDemandeDArgent],
  ["qualiopi-relance-impayee", relireDemandeDArgent],
  // L5d : changement de session.
  ["session-changement-stagiaire", relireSessionChangement],
  ["session-changement-entreprise", relireSessionChangement],
  // Règle « appel réel » (lot S3) : relus juste avant l'envoi. Les noms viennent de `demande-appel-noms.ts`.
  [NOMS_APPEL_APPORTEUR.offre, lecteurApporteurAppel(reglePartagee)],
  [NOMS_APPEL_APPORTEUR.rappelOffre, lecteurApporteurAppel(regleRappelOffre)],
  [NOMS_APPEL_APPORTEUR.coordonnees, lecteurApporteurAppel(reglePartagee)],
  [NOMS_APPEL_APPORTEUR.rappeler, lecteurApporteurAppel(reglePartagee)],
  [NOMS_APPEL_APPORTEUR.delaiFini, lecteurApporteurAppel(reglesDelaiFini)],
  [NOMS_APPEL_APPORTEUR.reservee, lecteurApporteurAppel(reglePartagee)],
  [NOMS_APPEL_APPORTEUR.reponse, lecteurApporteurAppel(regleReponse)],
  [
    NOMS_APPEL_APPORTEUR.attribuee,
    lecteurApporteurAppel(reglePartagee, { sansInterrupteur: true }),
  ],
  [NOM_APPEL_QUESTION_DECLARATION, lecteurDeclaration({ retenirSiTranchee: true })],
  [NOM_APPEL_DECISION_DECLARATION, lecteurDeclaration({ retenirSiTranchee: false })],
  [NOM_APPEL_CLIENT_ESSAI, relireClientEssai],
  ["apporteur-demande-via-page", lecteurReprise({ annonce: true })],
  ["garde-collaborateur-rappel", lecteurReprise({ annonce: false })],
  // Réservation d'une entreprise présentée : accusé, point des 10 jours, fin.
  [
    "apporteur-declaration-accuse",
    lecteurReservation({ statut: "reservee", champDate: "dateFin", sansRendezVous: false }),
  ],
  [
    "apporteur-reservation-j10",
    lecteurReservation({
      statut: "reservee",
      champDate: "dateFin",
      sansRendezVous: true,
      rappel: true,
    }),
  ],
  [
    "apporteur-reservation-terminee",
    lecteurReservation({ statut: "terminee", champDate: "dateTerme", sansRendezVous: true }),
  ],
]);
