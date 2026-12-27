/**
 * Qualiopi — Server Actions Inscriptions (Enrollment) T3.
 *
 * enrollTraineeAction            : inscrit un stagiaire à une session.
 * updateEnrollmentPresenceAction : met à jour le taux de présence + émargement.
 * setEnrollmentStatutAction      : change le statut d'une inscription.
 *
 * Idempotence enrollTraineeAction : P2002 sur @@unique [sessionId, traineeId]
 * → retour error "déjà inscrit" (pas de doublon silencieux).
 */

"use server";

import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  requireAdminWrite,
  logQualiopiActivity,
  donneesJournalQualiopi,
} from "@/server/actions/qualiopi/_guards";
import { creerQuestionnaire } from "@/server/qualiopi/satisfaction/satisfaction-service";
import { STATUTS_SORTIS } from "@/server/qualiopi/inscriptions/inscriptions-actives";
import {
  ACTION_JOURNAL_ADAPTATIONS,
  REPONSE_AUCUNE_ADAPTATION,
  estReponseAucuneAdaptation,
  reponseAdaptationConsignee,
} from "@/server/qualiopi/adaptation/reponse-organisme";
import { fermerAlertesAdaptationConsignee } from "@/server/qualiopi/adaptation/fermeture-alertes";
import { assertDossierOuvert } from "@/server/qualiopi/sessions/verrou-dossier-garde";
import { refusInscriptionReportee, retenirSession } from "@/server/qualiopi/sessions/reaffectation";

type ActionResult<T> = { data: T } | { error: string };

// ─────────────────────────────────────────────────────────────────────────────
// Enums Zod
// ─────────────────────────────────────────────────────────────────────────────

const ENROLLMENT_STATUTS = ["planifiee", "presente", "abandon", "exclu"] as const;

/** Longueur minimale du motif d'un retour de sortie vers un statut actif (ADR 0060, D7). */
const MOTIF_RETOUR_MIN = 10;

// ─────────────────────────────────────────────────────────────────────────────
// Schémas Zod
// ─────────────────────────────────────────────────────────────────────────────

const enrollTraineeSchema = z.object({
  sessionId: z.string().uuid(),
  traineeId: z.string().uuid(),
});

const updateEnrollmentPresenceSchema = z.object({
  id: z.string().uuid(),
  tauxPresencePct: z.number().int().min(0).max(100),
  emargementSigneAt: z.coerce.date().optional(),
});

const setEnrollmentStatutSchema = z.object({
  id: z.string().uuid(),
  statut: z.enum(ENROLLMENT_STATUTS),
  /**
   * Motif de SORTIE du dispositif. Obligatoire dès que `statut` est un statut
   * de sortie, ignoré sinon — la validation croisée vit dans l'action, parce
   * qu'elle doit dériver de `STATUTS_SORTIS` et non d'une liste recopiée ici.
   */
  motif: z.string().trim().max(500).optional(),
});

const setEnrollmentAdaptationsSchema = z.object({
  id: z.string().uuid(),
  // Adaptations réellement réalisées pour ce bénéficiaire (individualisation,
  // rythme, supports, situation de handicap). Vide → efface le champ (null).
  adaptationsRealisees: z.string().trim().max(5000),
  /**
   * Réponse « aucune adaptation nécessaire, après échange avec la personne ».
   * Le libellé est écrit par le SERVEUR (`REPONSE_AUCUNE_ADAPTATION`), jamais
   * tapé : le dossier d'audit et l'écran le reconnaissent. `adaptationsRealisees`
   * est alors ignoré.
   */
  aucuneAdaptationNecessaire: z.boolean().optional(),
});

// ─────────────────────────────────────────────────────────────────────────────
// Actions
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Inscrit un stagiaire à une session de formation.
 *
 * Statut initial : 'planifiee'.
 * @@unique [sessionId, traineeId] : P2002 → error "déjà inscrit".
 * Session reportée : refus, qui nomme la session de remplacement.
 */
export async function enrollTraineeAction(input: {
  sessionId: string;
  traineeId: string;
}): Promise<ActionResult<{ id: string }>> {
  const session = await requireAdminWrite();
  const parsed = enrollTraineeSchema.safeParse(input);
  if (!parsed.success) return { error: "Données invalides" };
  const v = parsed.data;
  // ADR 0060 — écriture VERROU : refusée sur un dossier clos.
  const verrou = await assertDossierOuvert(v.sessionId);
  if (!verrou.ok) return verrou;

  let created: { id: string } | { refus: string };
  try {
    // QNC L02 — l'inscription à une session d'ESSAI est d'essai elle aussi :
    // elle hérite du drapeau de sa session, une fois pour toutes.
    const cible = await prisma.trainingSession.findUnique({
      where: { id: v.sessionId },
      select: { estTestInterne: true },
    });
    created = await prisma.$transaction(async (tx) => {
      // Un report en cours est attendu, puis vu : la place ne naît jamais sur la session qu'il quitte.
      const actuelle = await retenirSession(tx, v.sessionId);
      const refus = actuelle && refusInscriptionReportee(actuelle);
      if (refus) return { refus };
      return tx.enrollment.create({
        data: {
          sessionId: v.sessionId,
          traineeId: v.traineeId,
          statut: "planifiee",
          ...(cible?.estTestInterne === true ? { estTestInterne: true } : {}),
        },
        select: { id: true },
      });
    });
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (code === "P2002") return { error: "Ce stagiaire est déjà inscrit à cette session" };
    return { error: "Erreur lors de l'inscription" };
  }
  if ("refus" in created) return { error: created.refus };

  // Les 3 questionnaires naissent AVEC l'inscription (idempotent) : le
  // positionnement (ind. 8) est disponible dans le portail sans attendre un
  // clic admin, et les relances J+1/J+30 ne pointent jamais vers un portail
  // vide. Fail-soft : les crons J+1/J+30 re-garantissent chaud/froid.
  for (const type of ["positionnement", "satisfaction_chaud", "satisfaction_froid"] as const) {
    try {
      await creerQuestionnaire({ enrollmentId: created.id, type });
    } catch {
      // fail-soft par questionnaire
    }
  }

  await logQualiopiActivity({
    action: "qualiopi.enrollment.create",
    targetType: "Enrollment",
    targetId: created.id,
    changes: { sessionId: v.sessionId, traineeId: v.traineeId },
    session,
  });

  return { data: { id: created.id } };
}

/**
 * Met à jour le taux de présence et la date de signature de l'émargement.
 * Appelé lors du traitement de la feuille d'émargement (post-session).
 */
export async function updateEnrollmentPresenceAction(input: {
  id: string;
  tauxPresencePct: number;
  emargementSigneAt?: Date;
}): Promise<ActionResult<{ id: string }>> {
  const session = await requireAdminWrite();
  const parsed = updateEnrollmentPresenceSchema.safeParse(input);
  if (!parsed.success) return { error: "Données invalides" };
  const { id, ...fields } = parsed.data;
  // ADR 0060 — écriture VERROU : refusée sur un dossier clos.
  const verrou = await assertDossierOuvert({ enrollmentId: id });
  if (!verrou.ok) return verrou;

  await prisma.enrollment.update({
    where: { id },
    data: {
      tauxPresencePct: fields.tauxPresencePct,
      ...(fields.emargementSigneAt !== undefined
        ? { emargementSigneAt: fields.emargementSigneAt }
        : {}),
    },
  });

  await logQualiopiActivity({
    action: "qualiopi.enrollment.presence",
    targetType: "Enrollment",
    targetId: id,
    changes: { tauxPresencePct: fields.tauxPresencePct },
    session,
  });

  return { data: { id } };
}

/**
 * Change le statut d'une inscription (planifiee → presente / abandon / exclu).
 */
export async function setEnrollmentStatutAction(input: {
  id: string;
  statut: (typeof ENROLLMENT_STATUTS)[number];
  motif?: string;
}): Promise<ActionResult<{ id: string }>> {
  const session = await requireAdminWrite();
  const parsed = setEnrollmentStatutSchema.safeParse(input);
  if (!parsed.success) return { error: "Données invalides" };
  const { id, statut, motif } = parsed.data;
  // ADR 0060 — écriture VERROU : refusée sur un dossier clos.
  const verrou = await assertDossierOuvert({ enrollmentId: id });
  if (!verrou.ok) return verrou;

  // 🔴 UNE SORTIE A UNE DATE ET UNE RAISON (2026-08-27).
  //
  // Cette action n'écrivait QUE le statut. `abandon` et `exclu` étaient
  // pourtant bien câblés partout ailleurs — hors des inscriptions actives, hors
  // des moyennes de présence, hors de la génération automatique d'attestation,
  // et comptés par l'indicateur `m4_taux_abandon`. Il manquait le QUAND et le
  // POURQUOI : sans date, impossible de dire combien d'heures ont été suivies ;
  // sans motif, l'indicateur rend un chiffre que personne ne peut analyser.
  //
  // 🔑 `STATUTS_SORTIS` est IMPORTÉ, jamais recopié : le jour où un statut de
  // sortie s'ajoute à l'énumération, il est daté et motivé sans qu'on y pense.
  // Une liste écrite ici serait invisible depuis le SSOT — c'est exactement la
  // dérive corrigée sur les gardes de rôle le même jour.
  const estSortie = (STATUTS_SORTIS as readonly string[]).includes(statut);
  const motifPropre = motif?.trim() ?? "";

  if (estSortie && motifPropre === "") {
    return {
      error:
        "Indiquez le motif de la sortie (abandon ou exclusion) : sans lui, le taux " +
        "d'abandon reste un chiffre que personne ne peut analyser.",
    };
  }

  // 🔴 ADR 0060 (D7) — un RETOUR de sortie vers un statut actif efface la date
  // et le motif de sortie. Effacés sans trace, ils disparaîtraient du dossier :
  // l'auditeur verrait un stagiaire présent sans savoir qu'il a été déclaré
  // sorti. L'ancienne sortie est donc écrite au journal AVANT l'effacement, et
  // le retour exige son propre motif.
  //
  // 🔑 Et la trace n'est PAS best-effort : `logQualiopiActivity` avale ses
  // erreurs, si bien qu'une insertion ratée laissait l'effacement se faire sans
  // trace. La trace et l'effacement partent dans la MÊME transaction : pas de
  // trace, pas d'effacement.
  let traceRetour: Awaited<ReturnType<typeof donneesJournalQualiopi>> | null = null;
  if (!estSortie) {
    const actuelle = await prisma.enrollment.findUnique({
      where: { id },
      select: { statut: true, sortieAt: true, sortieMotif: true },
    });
    if (actuelle === null) return { error: "Inscription introuvable" };
    if ((STATUTS_SORTIS as readonly string[]).includes(actuelle.statut)) {
      if (motifPropre.length < MOTIF_RETOUR_MIN) {
        return {
          error:
            `Indiquez pourquoi ce stagiaire redevient actif (${MOTIF_RETOUR_MIN} caractères au moins) : ` +
            "la sortie déclarée est conservée au journal, et le retour doit s'expliquer à côté d'elle.",
        };
      }
      traceRetour = await donneesJournalQualiopi({
        action: "qualiopi.enrollment.retour_de_sortie",
        targetType: "Enrollment",
        targetId: id,
        changes: {
          avant: {
            statut: actuelle.statut,
            sortieAt: actuelle.sortieAt?.toISOString() ?? null,
            sortieMotif: actuelle.sortieMotif,
          },
          apres: { statut },
          motifRetour: motifPropre,
        },
        session,
      });
    }
  }

  if (traceRetour !== null) {
    const trace = traceRetour;
    try {
      await prisma.$transaction(async (tx) => {
        await tx.activityLog.create({ data: trace });
        await tx.enrollment.update({
          where: { id },
          data: { statut, sortieAt: null, sortieMotif: null },
        });
      });
    } catch {
      return {
        error:
          "Le retour n'a pas été enregistré : la trace de l'ancienne sortie n'a pas pu être inscrite au journal. Réessayez.",
      };
    }
  } else {
    await prisma.enrollment.update({
      where: { id },
      data: estSortie
        ? { statut, sortieAt: new Date(), sortieMotif: motifPropre }
        : // Retour à un statut actif : on EFFACE la date et le motif. Sans cela,
          // une sortie annulée laisserait une date fantôme que les rapports
          // liraient comme une sortie réelle. La contrainte CHECK de la base
          // refuse d'ailleurs cette combinaison.
          { statut, sortieAt: null, sortieMotif: null },
    });
  }

  await logQualiopiActivity({
    action: `qualiopi.enrollment.statut.${statut}`,
    targetType: "Enrollment",
    targetId: id,
    changes: estSortie ? { statut, motif: motifPropre } : { statut },
    session,
  });

  return { data: { id } };
}

/**
 * Renseigne les adaptations RÉELLEMENT réalisées pour une inscription
 * (indicateur 10 : adaptation de la prestation / accompagnement individualisé,
 * situations de handicap). Sans ce write-path, le champ restait toujours null et
 * off.10 était structurellement incouvrable (cf. audit 2026-07-14). Une chaîne
 * vide efface le champ (null).
 */
export async function setEnrollmentAdaptationsAction(input: {
  id: string;
  adaptationsRealisees: string;
  aucuneAdaptationNecessaire?: boolean;
}): Promise<ActionResult<{ id: string }>> {
  const session = await requireAdminWrite();
  const parsed = setEnrollmentAdaptationsSchema.safeParse(input);
  if (!parsed.success) return { error: "Données invalides" };
  const { id, adaptationsRealisees, aucuneAdaptationNecessaire } = parsed.data;
  // ADR 0060 — écriture VERROU : refusée sur un dossier clos.
  const verrou = await assertDossierOuvert({ enrollmentId: id });
  if (!verrou.ok) return verrou;

  // 🔑 « Aucune adaptation nécessaire » ne remplace JAMAIS une adaptation déjà
  // consignée : un clic de trop effacerait la seule trace de ce qui a été fait
  // pour la personne. Pour changer une réponse, on la réécrit dans le champ.
  if (aucuneAdaptationNecessaire === true) {
    const actuelle = await prisma.enrollment.findUnique({
      where: { id },
      select: { adaptationsRealisees: true },
    });
    if (actuelle === null) return { error: "Inscription introuvable" };
    if (
      reponseAdaptationConsignee(actuelle.adaptationsRealisees) &&
      !estReponseAucuneAdaptation(actuelle.adaptationsRealisees)
    ) {
      return {
        error:
          "Une adaptation est déjà consignée pour cette inscription : modifiez-la dans le champ " +
          "plutôt que de la remplacer par « aucune adaptation nécessaire ».",
      };
    }
  }

  const value =
    aucuneAdaptationNecessaire === true
      ? REPONSE_AUCUNE_ADAPTATION
      : adaptationsRealisees.length > 0
        ? adaptationsRealisees
        : null;

  const inscription = await prisma.enrollment.update({
    where: { id },
    data: { adaptationsRealisees: value },
    select: { traineeId: true },
  });

  // 🔴 Indicateur 10 — une réponse consignée FERME les alertes d'adaptation.
  //
  // Avant, `besoin_adaptation_declare` se fermait à la main, et rien ne gardait
  // ce qui avait été répondu. La fermeture suit désormais la consignation, et
  // elle seule. Fail-soft : la réponse EST enregistrée ; une alerte restée
  // ouverte se referme au balayage suivant (règle balayée) ou à la main.
  let alertesFermees = 0;
  if (value !== null) {
    try {
      const f = await fermerAlertesAdaptationConsignee({
        enrollmentId: id,
        traineeId: inscription.traineeId,
      });
      alertesFermees = f.reponseNonConsignee + f.besoinDeclare + f.casComplexe;
    } catch (err) {
      console.error(
        "[setEnrollmentAdaptationsAction] fermeture des alertes d'adaptation en échec :",
        err instanceof Error ? err.message : String(err),
      );
    }
  }

  // Le journal est la DATE de la réponse — c'est lui que l'écran de session et
  // le dossier d'audit relisent. ⚠️ Il ne recopie JAMAIS le texte : une réponse
  // d'adaptation peut laisser deviner une situation de santé.
  await logQualiopiActivity({
    action: ACTION_JOURNAL_ADAPTATIONS,
    targetType: "Enrollment",
    targetId: id,
    changes: {
      adaptationsRenseignees: value !== null,
      reponse:
        value === null
          ? "effacee"
          : aucuneAdaptationNecessaire === true
            ? "aucune_adaptation_necessaire"
            : "adaptation",
      alertesFermees,
    },
    session,
  });

  return { data: { id } };
}
