// Server Actions admin /soumissions (M9 Tier 1 section 1).
//
// Doctrine CLAUDE.md §14 : tous les forms publics sont stockes en table
// `submissions`. Cette section permet a l'admin de :
//  - lister avec filtres (type / status / locale / date / search)
//  - voir le detail (incluant bookings lies si type='intervention')
//  - mettre a jour status + internalNotes + assignedTo
//  - exporter en CSV UTF-8 BOM (Excel-compatible)

"use server";

import { deleteCv } from "@/server/careers/cv-storage";
import { clesPiecesJointes, supprimerObjetsPiecesJointes } from "@/server/contact/pieces-jointes";
import { lireCvCandidat } from "@/lib/commercial-application/cv-candidat";
import { z } from "zod";
import * as Sentry from "@sentry/nextjs";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import {
  ecrireTrace,
  preparerTrace,
  preparerTraces,
  type LigneTrace,
  type RegleTrace,
} from "@/server/email-manuel/trace-effacement";
import {
  journaliserTraceImpossible,
  MESSAGE_TRACE_NON_PREPAREE,
} from "@/server/email-manuel/trace-refus";
import { getClientIp } from "@/lib/client-ip";
import { adminPath } from "@/lib/admin-path";
import { decryptPii } from "@/lib/pii-crypto";
import { lirePii, VALEUR_ILLISIBLE } from "./pii-tolerante";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { csvEscape } from "@/lib/csv";
import { creerOuDedup } from "@/server/qualiopi/alertes/alertes-service";
import { ROI_DETAILS_KEYS as K } from "@/lib/roi/submission-details";
import { peutConsulter, peutOuvrirRubriqueApporteurs } from "@/server/auth/habilitations";
import { estApporteur } from "@/lib/commercial-application/est-apporteur";
import { listSubmissions } from "./reads";
import {
  DETAIL_AUTRE_MIN,
  garderSuppressionCandidat,
  LIBELLE_MOTIF,
  MOT_CONFIRMATION,
  MOTIFS_EFFACEMENT,
  type MotifEffacement,
} from "./garde-suppression-candidat";
import {
  listerCandidatsParOnglet,
  type OptionsCandidats,
} from "@/features/commercial-application/liste-apporteurs-par-etape";
import type { SubmissionListResult } from "./reads";
import {
  listSubmissionsSchema,
  buildSubmissionsWhere,
  normalizeSearch,
  matchSubmissionSearch,
  exportedScope,
  type ListSubmissionsInput,
} from "./query";
import type { Prisma } from "../../../prisma/generated/client";

// ============================================================
// AUTH guard helper (RBAC simple V1 : super_admin/admin/editor)
// ============================================================

async function requireAdminWriteSession() {
  const session = await auth();
  if (!session?.user?.id) throw new Error("unauthorized");
  const role = (session.user as { role?: string }).role;
  if (role !== "super_admin" && role !== "admin" && role !== "editor") {
    throw new Error("forbidden");
  }
  return { userId: session.user.id, role };
}

async function requireAdminReadSession() {
  const session = await auth();
  if (!session?.user?.id) throw new Error("unauthorized");
  const role = (session.user as { role?: string }).role;
  if (!peutConsulter(role)) throw new Error("forbidden");
  return { role };
}

/**
 * Les candidats apporteurs suivent le droit de la rubrique « Apporteurs d'affaires ». Pour un rôle
 * à qui elle est fermée : le périmètre « apporteurs » est refusé, tout autre filtre les exclut.
 */
function sansCandidatsSiRubriqueFermee(
  role: string | undefined,
  input: Partial<ListSubmissionsInput>,
): Partial<ListSubmissionsInput> {
  if (peutOuvrirRubriqueApporteurs(role)) return input;
  if (input.perimetre === "apporteurs") throw new Error("forbidden");
  return { ...input, perimetre: "hors-apporteurs" };
}

// ============================================================
// listSubmissions — filtres + pagination
// ============================================================
//
// Le schéma de filtres et la construction du `where` vivent dans `./query`
// (module NON `"use server"`, puisqu'il exporte des fonctions synchrones). Ils
// y ont été déplacés le 2026-08-18 parce que le listing et l'export en avaient
// chacun leur version, et que celle de l'export oubliait quatre clauses — dont
// la corbeille.

export type { ListSubmissionsInput } from "./query";

// Les deux formes du résultat vivent dans `./reads`, avec la lecture qui les
// produit. Re-exportées ici en TYPES — un `export type` ne crée aucun point
// d'entrée réseau, contrairement à un export de valeur dans un module
// `"use server"`.
export type { SubmissionListItem, SubmissionListResult } from "./reads";

/**
 * ⚠️ **LA GARDE EST INTACTE, ET C'EST LA SEULE CHOSE QUI COMPTE ICI.** Le corps
 *    a été déplacé dans `./reads` — mot pour mot, sans une modification — pour
 *    qu'un appelant SANS session de navigateur (le handler `/api/mcp`, qui
 *    porte un secret partagé) puisse lire sans passer par une Server Action.
 *
 *    Ce fichier est `"use server"` : **chaque export y devient un point d'entrée
 *    réseau.** Une lecture sans garde exportée d'ici serait appelable depuis
 *    n'importe quel navigateur. C'est pourquoi la lecture nue vit ailleurs, et
 *    pourquoi cette action-ci reste le SEUL chemin exposé.
 */
export async function listSubmissionsAction(
  input: Partial<ListSubmissionsInput> = {},
): Promise<SubmissionListResult> {
  const { role } = await requireAdminReadSession();
  return listSubmissions(sansCandidatsSiRubriqueFermee(role, input));
}

/**
 * La liste « Candidats apporteurs » par onglet (maquette du 2026-12-07) : même
 * garde de lecture. Appelée par la page serveur, jamais par un composant client.
 */
export async function listCandidatsParOngletAction(
  input: Partial<ListSubmissionsInput>,
  options: OptionsCandidats,
) {
  const { role } = await requireAdminReadSession();
  if (!peutOuvrirRubriqueApporteurs(role)) throw new Error("forbidden");
  return listerCandidatsParOnglet(input, options);
}

// ============================================================
// getSubmissionDetail
// ============================================================

export async function getSubmissionDetailAction(id: string) {
  const { role } = await requireAdminReadSession();
  const submission = await prisma.submission.findUnique({
    where: { id },
  });
  if (!submission) return submission;
  if (!peutOuvrirRubriqueApporteurs(role) && estApporteur(submission.details)) return null;
  // Déchiffre le PII stocké chiffré (enc:v1). No-op sur les valeurs en clair.
  return {
    ...submission,
    contactName: lirePii(submission.contactName, "fiche"),
    contactEmail: lirePii(submission.contactEmail, "fiche"),
    contactPhone: lirePii(submission.contactPhone, "fiche"),
    address: lirePii(submission.address, "fiche"),
  };
}

// ============================================================
// updateSubmission — status + internalNotes + assignedTo
// ============================================================

const updateSubmissionSchema = z.object({
  id: z.string().uuid(),
  // Pas de « archived » : ce chemin n'écrirait ni `archivedAt` ni l'arrêt des relances. Archiver
  // passe par `transitions.ts`.
  status: z.enum(["new", "in_progress", "processed"]).optional(),
  internalNotes: z.string().max(5000).nullable().optional(),
  assignedTo: z.string().max(100).nullable().optional(),
});
export type UpdateSubmissionState = { ok: true } | { ok: false; error: string };

export async function updateSubmissionAction(
  _prev: UpdateSubmissionState,
  formData: FormData,
): Promise<UpdateSubmissionState> {
  let session;
  try {
    session = await requireAdminWriteSession();
  } catch {
    return { ok: false, error: "Permission insuffisante." };
  }

  // 🔴 Un champ ABSENT du formulaire n'écrit RIEN (2026-09-19). Le bouton
  // « Marquer traité » de la liste n'envoie que `id` et `status` ; or
  // `formData.get()` d'un champ absent rend `null`, qui devenait
  // `internalNotes: null` — un clic de tri effaçait les notes de l'appel et
  // l'assignation. Seul un champ PRÉSENT mais vide efface : c'est le geste
  // « vider la note » de la fiche, qui envoie toujours ses deux champs.
  const parsed = updateSubmissionSchema.safeParse({
    id: formData.get("id"),
    status: formData.get("status") || undefined,
    internalNotes: formData.has("internalNotes")
      ? formData.get("internalNotes") || null
      : undefined,
    assignedTo: formData.has("assignedTo") ? formData.get("assignedTo") || null : undefined,
  });
  if (!parsed.success) return { ok: false, error: "Champs invalides." };
  if (!peutOuvrirRubriqueApporteurs(session.role)) {
    const fiche = await prisma.submission.findUnique({
      where: { id: parsed.data.id },
      select: { details: true },
    });
    if (estApporteur(fiche?.details)) return { ok: false, error: "Permission insuffisante." };
  }

  const ip = await getClientIp();
  const data: Record<string, unknown> = {};
  if (parsed.data.status !== undefined) data.status = parsed.data.status;
  if (parsed.data.internalNotes !== undefined) data.internalNotes = parsed.data.internalNotes;
  if (parsed.data.assignedTo !== undefined) data.assignedTo = parsed.data.assignedTo;

  await prisma.$transaction([
    prisma.submission.update({ where: { id: parsed.data.id }, data }),
    prisma.activityLog.create({
      data: {
        adminUserId: session.userId,
        action: "submission.updated",
        targetType: "submission",
        targetId: parsed.data.id,
        // La note n'est jamais recopiée au journal : il dit seulement qu'elle a changé.
        changes: {
          ...(parsed.data.status !== undefined ? { status: parsed.data.status } : {}),
          ...(parsed.data.assignedTo !== undefined ? { assignedTo: parsed.data.assignedTo } : {}),
          ...(parsed.data.internalNotes !== undefined ? { internalNotesModifiees: true } : {}),
        },
        ipAddress: ip,
      },
    }),
  ]);
  revalidateEcransDesDemandes();
  return { ok: true };
}

// ============================================================
// eraseSubmission — droit a l'effacement RGPD (Sprint 24 / D1)
// ============================================================
//
// Suppression hard du Submission. Conserve une trace dans activity_log avec
// l'action `submission.erased` (RGPD-grade : audit trail de la demande
// d'effacement préservé sans réintroduire les PII supprimées).
// Reservé super_admin uniquement (RGPD écrasement = haute responsabilité).

const eraseSubmissionSchema = z.object({
  id: z.string().uuid(),
  /** Détail libre facultatif (obligatoire en pratique pour « Autre »). */
  reason: z.string().max(500).optional(),
  motif: z.enum(MOTIFS_EFFACEMENT),
  mot: z.string(),
});
export type EraseSubmissionState = { ok: true } | { ok: false; error: string };

export async function eraseSubmissionAction(
  _prev: EraseSubmissionState,
  formData: FormData,
): Promise<EraseSubmissionState> {
  const session = await auth();
  if (!session?.user?.id) return { ok: false, error: "Permission insuffisante." };
  const role = (session.user as { role?: string }).role;
  if (role !== "super_admin") {
    return { ok: false, error: "Effacement RGPD réservé super_admin." };
  }
  const parsed = eraseSubmissionSchema.safeParse({
    id: formData.get("id"),
    reason: formData.get("reason") || undefined,
    motif: formData.get("motif"),
    mot: formData.get("mot") ?? "",
  });
  if (!parsed.success) {
    return {
      ok: false,
      error: "Choisissez un motif (Test, Doublon, Demande de la personne, Autre).",
    };
  }
  if (parsed.data.mot.trim() !== MOT_CONFIRMATION) {
    return { ok: false, error: `Tapez le mot ${MOT_CONFIRMATION} pour confirmer.` };
  }
  const refusMotif = verifierMotif(parsed.data.motif, parsed.data.reason);
  if (refusMotif) return { ok: false, error: refusMotif };
  return effacerUneSubmission(session.user.id, parsed.data.id, {
    motif: parsed.data.motif,
    detail: parsed.data.reason,
  });
}

/** Le motif « Autre » exige un détail (vérifié côté serveur, jamais seulement à l'écran). */
/** `null` si le motif est recevable, sinon la phrase de refus. */
function verifierMotif(motif: MotifEffacement, detail: string | undefined): string | null {
  if (motif === "autre" && (detail ?? "").trim().length < DETAIL_AUTRE_MIN) {
    return `Motif « ${LIBELLE_MOTIF.autre} » : précisez-le (${DETAIL_AUTRE_MIN} caractères au moins).`;
  }
  return null;
}

export type ResultatLot = {
  ok: boolean;
  details: { id: string; ok: boolean; raison?: string }[];
};

/** Effacement en lot : réservé super_admin, motif + mot EFFACER, même logique fiche par fiche. */
export async function bulkEffacerCandidatsAction(
  ids: string[],
  motif: string,
  mot: string,
  detail?: string,
): Promise<ResultatLot> {
  const session = await auth();
  const refus = (raison: string): ResultatLot => ({
    ok: false,
    details: ids.map((id) => ({ id, ok: false, raison })),
  });
  if (!session?.user?.id) return refus("Permission insuffisante.");
  if ((session.user as { role?: string }).role !== "super_admin") {
    return refus("Effacement RGPD réservé super_admin.");
  }
  const m = z.enum(MOTIFS_EFFACEMENT).safeParse(motif);
  const lot = z.array(z.string().uuid()).min(1).max(100).safeParse(ids);
  if (!m.success || !lot.success)
    return refus("Choisissez un motif et une liste valide (100 max).");
  if (mot.trim() !== MOT_CONFIRMATION)
    return refus(`Tapez le mot ${MOT_CONFIRMATION} pour confirmer.`);
  const refusMotif = verifierMotif(m.data, detail);
  if (refusMotif) return refus(refusMotif);
  const details: ResultatLot["details"] = [];
  // Doublons écartés (un même id deux fois ne s'efface pas deux fois) ; un échec isolé
  // n'interrompt pas le lot : chaque fiche rend son propre `{ id, ok, raison }`.
  const uniques = [...new Set(lot.data)];
  // Échec de la lecture groupée : chaque fiche prépare la sienne (et échoue seule s'il le faut).
  const traces = await tracesDuLot(uniques, m.data).catch(() => null);
  for (const id of uniques) {
    try {
      const r = await effacerUneSubmission(
        session.user.id,
        id,
        { motif: m.data, detail },
        traces?.get(id),
      );
      details.push(r.ok ? { id, ok: true } : { id, ok: false, raison: r.error });
    } catch (err) {
      Sentry.captureException(err, { tags: { action: "bulkEffacerCandidatsAction" } });
      details.push({ id, ok: false, raison: "Effacement impossible : réessayez." });
    }
  }
  return { ok: details.every((d) => d.ok), details };
}

const REFUS_PAS_A_LA_CORBEILLE = "Mettez d'abord la fiche à la corbeille.";

/** Refus métier levé DANS la transaction (annule le delete) puis rendu en réponse propre. */
class RefusEffacement extends Error {}

const regleDuMotif = (motif: MotifEffacement): RegleTrace =>
  motif === "demande_personne" ? "toujours" : "si_interdite";

/**
 * Les traces d'un lot, avec UNE lecture groupée (une fiche seule en fait une centaine). Une fiche
 * introuvable ou une adresse illisible part sans adresse : la demande mène à la sienne.
 */
async function tracesDuLot(
  ids: ReadonlyArray<string>,
  motif: MotifEffacement,
): Promise<Map<string, LigneTrace[]>> {
  const traces = await preparerTraces(
    ids.map((id) => ({
      depart: { fiches: [{ entiteType: "Submission", entiteId: id }] },
      regle: regleDuMotif(motif),
      origine: "demande",
      cibleId: id,
    })),
  );
  return new Map(ids.map((id, i) => [id, traces[i]!]));
}

/** Effacement d'UNE fiche (partagé entre l'action unitaire et le lot). Le seul `.delete(` du fichier. */
async function effacerUneSubmission(
  userId: string,
  id: string,
  motifSaisi: { motif: MotifEffacement; detail?: string | undefined },
  tracePreparee?: LigneTrace[],
): Promise<EraseSubmissionState> {
  // Journal : le CODE du motif et la longueur du détail seulement, jamais le texte libre
  // (il peut nommer la personne dont on efface la fiche).
  const parsed = {
    data: {
      id,
      motif: motifSaisi.motif,
      detailLongueur: (motifSaisi.detail ?? "").trim().length,
    },
  };
  const ip = await getClientIp();
  // Premier contrôle, hors transaction (réponse rapide) ; le contrôle qui FAIT FOI est refait
  // sous verrou dans la transaction, juste avant le delete.
  const etat = await prisma.submission.findUnique({ where: { id }, select: { deletedAt: true } });
  if (!etat) return { ok: false, error: "Fiche introuvable." };
  if (etat.deletedAt === null) return { ok: false, error: REFUS_PAS_A_LA_CORBEILLE };
  const decision = await garderSuppressionCandidat(id);
  if (!decision.effacementPermis) {
    return { ok: false, error: decision.refusEffacement ?? "Effacement refusé." };
  }

  // 🔴 2026-09-19 — L'ADRESSE EN CLAIR, LUE AVANT D'EFFACER.
  //
  // Deux usages, et aucun des deux n'est possible après coup :
  //   · retirer les envois programmés (relances J+2 / J+7, kit du dossier
  //     commencé) — des jobs retardés retrouvés par l'EMPREINTE de l'adresse.
  //     Une fois la ligne supprimée, plus rien ne les relie à la personne, et
  //     ils partiraient vers quelqu'un qui vient d'obtenir l'effacement ;
  //   · l'empreinte d'audit, qui doit porter sur l'adresse EN CLAIR : calculée
  //     sur le texte chiffré (IV aléatoire), elle ne prouverait sur rien.
  // `decryptPii` rend la valeur telle quelle pour une ligne ancienne non
  // chiffrée ; s'il échoue, on garde le texte stocké (comportement antérieur).
  const avant = await prisma.submission.findUnique({
    where: { id: parsed.data.id },
    select: { contactEmail: true },
  });
  let adresseClaire: string | null = null;
  if (avant) {
    try {
      adresseClaire = decryptPii(avant.contactEmail);
    } catch (err) {
      Sentry.captureException(err, { tags: { action: "eraseSubmissionAction", step: "pii" } });
    }
  }
  // Trace durable, lue AVANT d'effacer : « Demande de la personne » bloque toujours ; les autres
  // motifs ne bloquent que qui était déjà opposé ou effacé. Avant l'annulation des relances aussi :
  // un refus ne doit rien avoir touché.
  let trace: LigneTrace[];
  try {
    trace =
      tracePreparee ??
      (await preparerTrace(
        { adresses: [adresseClaire], fiches: [{ entiteType: "Submission", entiteId: id }] },
        { regle: regleDuMotif(parsed.data.motif), origine: "demande", cibleId: id },
      ));
  } catch (err) {
    journaliserTraceImpossible("demande", err);
    return { ok: false, error: MESSAGE_TRACE_NON_PREPAREE };
  }
  if (adresseClaire) {
    try {
      // Import dynamique : le module des relances tire les files BullMQ, que
      // les autres actions de ce fichier n'ont pas à charger.
      const { annulerRelancesLeadApporteur } =
        await import("@/features/commercial-application/relances-lead-apporteur");
      await annulerRelancesLeadApporteur(adresseClaire, "Envoi annulé : effacement RGPD.");
    } catch (err) {
      // Best-effort : l'effacement ne doit jamais attendre une file. Le filet
      // du worker retient de toute façon un envoi vers une fiche effacée.
      Sentry.captureException(err, {
        tags: { action: "eraseSubmissionAction", step: "annuler-relances" },
      });
    }
  }

  // Pièces jointes du formulaire de contact (2026-10-15) : les lignes partent en
  // cascade avec la demande, pas les objets R2. Clés lues AVANT, objets retirés
  // APRÈS la transaction — même raison que le CV ci-dessous.
  const clesPieces = await clesPiecesJointes(parsed.data.id);

  let cheminCv: string | null = null;
  let ficheLieeId: string | null = null;
  try {
    await prisma.$transaction(async (tx) => {
      // Verrou de ligne : une corbeille, une restauration ou un lien de dossier concurrent attend
      // la fin de cette transaction, et les faits relus ci-dessous sont ceux qui seront effacés.
      await tx.$queryRaw`SELECT id FROM submissions WHERE id = ${id}::uuid FOR UPDATE`;
      const sub = await tx.submission.findUnique({
        where: { id: parsed.data.id },
        select: {
          id: true,
          type: true,
          contactEmail: true,
          details: true,
          ficheClientId: true,
          deletedAt: true,
        },
      });
      if (!sub) throw new Error("submission_not_found");
      if (sub.deletedAt === null) throw new RefusEffacement(REFUS_PAS_A_LA_CORBEILLE);
      const faitsSousVerrou = await garderSuppressionCandidat(id, tx);
      if (!faitsSousVerrou.effacementPermis) {
        throw new RefusEffacement(faitsSousVerrou.refusEffacement ?? "Effacement refusé.");
      }
      cheminCv = lireCvCandidat(sub.details)?.fichier?.storagePath ?? null;

      await tx.submission.delete({ where: { id: parsed.data.id } });
      await ecrireTrace(tx, trace);

      // La fiche prospect née de ce message N'EST PAS supprimée. L'alerte part APRÈS le commit
      // (voir plus bas) : une alerte déjà ouverte pour la même fiche ne doit jamais annuler l'effacement.
      ficheLieeId = sub.ficheClientId;

      // Activity log RGPD : on ne re-stocke pas l'email supprimé en clair, on
      // conserve uniquement le hash + reason + targetId pour traçabilité.
      const emailHash = await hashEmailForAudit(adresseClaire ?? sub.contactEmail);
      await tx.activityLog.create({
        data: {
          adminUserId: userId,
          action: "submission.erased",
          targetType: "submission",
          targetId: parsed.data.id,
          changes: {
            motif: parsed.data.motif,
            detailLongueur: parsed.data.detailLongueur,
            submissionType: sub.type,
            contactEmailHash: emailHash,
          },
          ipAddress: ip,
        },
      });
    });
  } catch (err) {
    if (err instanceof RefusEffacement) return { ok: false, error: err.message };
    throw err;
  }

  // Le CV d'un candidat apporteur (2026-09-28) vit sur le disque, pas en base :
  // la ligne supprimée ne l'emporte pas. Après la transaction, jamais avant —
  // un fichier effacé pour une ligne qui survit serait une perte sans effacement.
  await deleteCv(cheminCv);
  await supprimerObjetsPiecesJointes(clesPieces);
  await couperFicheCandidatCrm(id, adresseClaire, parsed.data.motif);

  // Rien ne s'efface tout seul : la fiche reste, Will en est prévenu (aucune donnée de la
  // personne dans l'alerte, seulement la cible). `creerOuDedup` absorbe une alerte déjà ouverte ;
  // toute autre panne est signalée sans jamais défaire ni bloquer l'effacement déjà validé.
  if (ficheLieeId) {
    try {
      await creerOuDedup({
        code: "visio.fiche_de_message_efface",
        niveau: "important",
        titre: "Message effacé (art. 17) : sa fiche prospect est restée, à examiner",
        message:
          "Un message relié à cette fiche vient d'être effacé à la demande de la personne. " +
          "La fiche n'a PAS été supprimée : à examiner et, si besoin, à effacer à la main.",
        cibleType: "Client",
        cibleId: ficheLieeId,
        metadata: { origine: "effacement-message" },
      });
    } catch (err) {
      Sentry.captureException(err, {
        tags: { action: "eraseSubmissionAction", step: "alerte-fiche" },
      });
    }
  }

  revalidateEcransDesDemandes();
  return { ok: true };
}

/**
 * Suivi CRM des prospects (ADR 0051 § m) : la demande est supprimée, l'empreinte de l'adresse ne
 * doit pas lui survivre. La ligne reste, sans clé : le passage suivant du worker clôt la fiche.
 * Ménage d'un doublon : la clé reste tant qu'une autre demande ou un dossier la porte.
 */
async function couperFicheCandidatCrm(
  submissionId: string,
  adresse: string | null,
  motif: MotifEffacement,
): Promise<void> {
  try {
    const cle = adresse ? hashEmailForLookup(adresse) : null;
    const encoreVivante =
      motif !== "demande_personne" &&
      cle !== null &&
      ((await prisma.submission.count({ where: { contactEmailHash: cle } })) > 0 ||
        (await prisma.apporteurReseau.count({ where: { emailHash: cle } })) > 0);
    await prisma.crmReseauCandidatSynchro.updateMany({
      where: { OR: [{ submissionId }, ...(cle && !encoreVivante ? [{ clePersonne: cle }] : [])] },
      data: { submissionId: null, ...(encoreVivante ? {} : { clePersonne: null }) },
    });
  } catch (err) {
    // Table pas encore migrée : rien à couper. Sinon signalé, sans défaire l'effacement validé.
    if ((err as { code?: unknown } | null)?.code !== "P2021")
      Sentry.captureException(err, {
        tags: { action: "eraseSubmissionAction", step: "fiche-candidat-crm" },
      });
  }
}

/**
 * Rafraîchit les écrans qui LISTENT réellement les demandes.
 *
 * `/submissions` n'est plus qu'une redirection permanente vers
 * `/contacts/messages` (2026-05-26) : la revalider ne rafraîchissait aucun
 * écran. Les listes vivent sous `/contacts`, et les candidatures d'apporteurs
 * sous `/contacts/commercial`.
 */
function revalidateEcransDesDemandes(): void {
  revalidatePath(adminPath("fr", "contacts"));
  revalidatePath(adminPath("fr", "contacts/commercial"));
}

// Hash email SHA-256 hex pour audit trail RGPD (Sprint 24 / D1).
// Permet de prouver qu'une demande d'effacement a porté sur une donnée
// précise, sans réintroduire l'email en clair dans activity_log.
async function hashEmailForAudit(email: string): Promise<string> {
  const data = new TextEncoder().encode(email.toLowerCase().trim());
  const buf = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

// ============================================================
// exportSubmissionsCsv — UTF-8 BOM (Excel compatible)
// ============================================================
//
// 🔴 CE QUI A CHANGÉ LE 2026-08-18 (préalable CRM, ligne 13)
// ----------------------------------------------------------
// 1. LE PLAFOND ÉTAIT MUET. `take: 5000` tronquait sans rien dire : ni en-tête,
//    ni ligne, ni journal. Un opérateur téléchargeait 5 000 lignes en croyant
//    tenir la totalité, et c'est aussi l'outil de réponse à une demande d'accès
//    RGPD — une troncature muette y est une réponse FAUSSE.
//    Il est remplacé par une pagination interne par curseur : l'export rend
//    désormais N lignes pour N soumissions. Un garde-fou dur subsiste
//    (`PLAFOND_EXPORT`), mais il est BRUYANT (ligne visible dans le fichier,
//    Sentry, journal RGPD) et fixé dix fois plus haut — voir sa justification.
//
// 2. LE PÉRIMÈTRE DIVERGEAIT. Le `where` était reconstruit ici, en oubliant la
//    corbeille, les archives, la plage de dates et le statut réponse : l'export
//    ressortait des messages supprimés et ignorait les filtres de l'écran. Il
//    n'y a plus qu'un constructeur, dans `./query`.
//
// 3. `parsed.pageSize` / `parsed.page` étaient posés à 100 / 1 pour satisfaire
//    Zod et n'étaient JAMAIS relus. Le raccourci est resté, mais il est nommé.

/**
 * Taille d'une page lue en base pendant l'export.
 *
 * 500 lignes × ~400 octets de champs sélectionnés ≈ 200 ko en vol. La mémoire
 * de la requête est donc bornée par la page, pas par la taille de la base.
 */
const TAILLE_PAGE_EXPORT = 500;

/**
 * Garde-fou dur, VOLONTAIREMENT conservé — et le chiffre est motivé.
 *
 * Une Server Action ne peut pas diffuser en flux : elle retourne le CSV en une
 * seule chaîne, qui est ensuite recopiée par la sérialisation RSC. Le coût
 * mémoire est donc proportionnel au TOTAL, pas à la page.
 *
 * Mesure sur une ligne réelle de cet export (22 colonnes, `details` non
 * sérialisé — seules des clés dérivées en sortent) : ~250 à 400 octets. À
 * 50 000 lignes : ~20 Mo de CSV, soit ~40 Mo en UTF-16 côté V8, plus le tableau
 * de lignes et la copie RSC — de l'ordre de 100 à 150 Mo au pic. C'est tenable
 * dans le conteneur ; 200 000 lignes ne le seraient pas.
 *
 * 50 000 correspond à ~137 soumissions PAR JOUR pendant un an. Le volume réel
 * est de l'ordre de quelques unités par jour : ce plafond n'est pas atteignable
 * à l'échelle du produit. S'il l'était, le remède n'est pas de l'augmenter mais
 * de diffuser depuis le route handler (`api/admin/submissions/export`), ce que
 * l'action ne peut structurellement pas faire.
 */
const PLAFOND_EXPORT = 50_000;

export async function exportSubmissionsCsvAction(
  input: Partial<ListSubmissionsInput> = {},
): Promise<{ filename: string; csv: string }> {
  // Sprint 15 fix Fork 2 C2-2 : RGPD — export PII reservé super_admin/admin
  const session = await requireAdminWriteSession();
  // `page` / `pageSize` ne servent qu'à satisfaire le schéma partagé avec le
  // listing : l'export ne pagine pas pour l'utilisateur, il pagine en interne.
  const parsed = listSubmissionsSchema.parse({
    ...sansCandidatsSiRubriqueFermee(session.role, input),
    pageSize: 100,
    page: 1,
  });

  const where = buildSubmissionsWhere(parsed);
  const searchQ = normalizeSearch(parsed.search);

  const selection = {
    id: true,
    type: true,
    status: true,
    locale: true,
    companyName: true,
    sector: true,
    contactName: true,
    contactRole: true,
    contactEmail: true,
    contactPhone: true,
    employeesCount: true,
    address: true,
    assignedTo: true,
    internalNotes: true,
    submittedAt: true,
    // `details` porte le type métier fin, l'attribution publicitaire et — pour
    // les leads du simulateur — le gain estimé. Il n'était pas sélectionné :
    // l'export était donc inutilisable pour prioriser un rappel ou alimenter
    // un CRM, alors que la donnée existe en base depuis le premier jour.
    details: true,
  } as const;

  const headers = [
    "id",
    "type",
    "status",
    "locale",
    "companyName",
    "sector",
    "contactName",
    "contactRole",
    "contactEmail",
    "contactPhone",
    "employeesCount",
    "address",
    "assignedTo",
    "internalNotes",
    "submittedAt",
    // Type métier fin : `type` ne connaît que 5 valeurs d'enum, l'essentiel de
    // la distinction vit dans `details.unifiedType`.
    "categorie",
    // Attribution publicitaire — sans elle, impossible de rapprocher un lead
    // de la campagne qui l'a payé.
    "utmSource",
    "utmMedium",
    "utmCampaign",
    // Spécifique simulateur : vide pour les autres formulaires.
    "gainEstimeEurAn",
    "heuresEstimeesAn",
    "maturiteNumerique",
    "lienRapport",
  ];
  // 🔴 L'échappement local ne protégeait QUE le séparateur et les guillemets ;
  // il laissait passer un champ commençant par `=`, `+`, `-` ou `@`, que le
  // tableur ÉVALUE à l'ouverture. Le helper partagé (`@/lib/csv`) neutralise ce
  // préfixe, comme le fait déjà l'export public de l'observatoire.
  const escape = csvEscape;
  // `details` est un Json libre : on y pioche défensivement, une clé absente
  // ne doit jamais faire échouer l'export entier.
  const lire = (source: unknown, ...chemin: string[]): unknown => {
    let courant = source;
    for (const cle of chemin) {
      if (typeof courant !== "object" || courant === null) return undefined;
      courant = (courant as Record<string, unknown>)[cle];
    }
    return courant;
  };

  /** Une ligne DB → une ligne CSV, PII déchiffré. */
  const versLigne = (
    raw: Prisma.SubmissionGetPayload<{ select: typeof selection }>,
  ): {
    csv: string;
    illisibles: number;
    recherche: {
      contactEmail: string;
      contactName: string;
      companyName: string;
      contactPhone: string;
    };
  } => {
    const d = raw.details;
    // Déchiffre le PII (enc:v1) pour un export lisible. No-op sur le clair.
    const r: Record<string, unknown> = {
      ...raw,
      contactName: lirePii(raw.contactName, "export"),
      contactEmail: lirePii(raw.contactEmail, "export"),
      contactPhone: lirePii(raw.contactPhone, "export"),
      address: lirePii(raw.address, "export"),
      // Les noms de clés viennent de `ROI_DETAILS_KEYS`, partagé avec
      // l'écriture : un renommage côté simulateur casse le typecheck au lieu
      // de vider ces colonnes en silence.
      categorie: lire(d, K.categorie),
      utmSource: lire(d, K.funnel, "utm", "utm_source"),
      utmMedium: lire(d, K.funnel, "utm", "utm_medium"),
      utmCampaign: lire(d, K.funnel, "utm", "utm_campaign"),
      gainEstimeEurAn: lire(d, K.gain),
      heuresEstimeesAn: lire(d, K.heures),
      maturiteNumerique: lire(d, K.maturite),
      lienRapport: lire(d, K.rapport),
    };
    return {
      csv: headers.map((h) => escape(r[h])).join(";"),
      illisibles: [r["contactName"], r["contactEmail"], r["contactPhone"], r["address"]].filter(
        (v) => v === VALEUR_ILLISIBLE,
      ).length,
      recherche: {
        contactEmail: String(r["contactEmail"] ?? ""),
        contactName: String(r["contactName"] ?? ""),
        companyName: String(r["companyName"] ?? ""),
        contactPhone: String(r["contactPhone"] ?? ""),
      },
    };
  };

  // ── Lecture paginée par CURSEUR ─────────────────────────────────────────────
  //
  // Curseur et non `skip`/`take` : l'ordre est `submittedAt desc`, et une
  // soumission qui arrive PENDANT l'export décalerait toute la fenêtre — avec
  // `skip`, la même ligne serait rendue deux fois et une autre sautée. Le
  // couple (`submittedAt`, `id`) rend l'ordre total, donc le curseur stable.
  const lines: string[] = [];
  let curseur: string | null = null;
  let tronque = false;
  let illisibles = 0;
  let ecarteesSansLecture = 0;
  for (;;) {
    const page: Prisma.SubmissionGetPayload<{ select: typeof selection }>[] =
      await prisma.submission.findMany({
        where,
        orderBy: [{ submittedAt: "desc" }, { id: "desc" }],
        take: TAILLE_PAGE_EXPORT,
        ...(curseur ? { cursor: { id: curseur }, skip: 1 } : {}),
        select: selection,
      });
    if (page.length === 0) break;
    for (const raw of page) {
      const l = versLigne(raw);
      // La recherche libre porte sur des champs CHIFFRÉS : elle ne peut pas
      // être une clause SQL, elle s'applique après déchiffrement — ligne à
      // ligne, donc sans le plafond de scan de 2 000 lignes du listing.
      if (searchQ && !matchSubmissionSearch(l.recherche, searchQ)) {
        // Coordonnée illisible : la demande est peut-être celle qu'on cherche.
        if (Object.values(l.recherche).includes(VALEUR_ILLISIBLE)) ecarteesSansLecture += 1;
        continue;
      }
      lines.push(l.csv);
      illisibles += l.illisibles;
      if (lines.length >= PLAFOND_EXPORT) {
        tronque = true;
        break;
      }
    }
    if (tronque || page.length < TAILLE_PAGE_EXPORT) break;
    curseur = page[page.length - 1]!.id;
  }

  // Compté AVANT l'éventuelle ligne d'avertissement : le journal RGPD doit dire
  // combien de soumissions sont sorties, pas combien de lignes contient le
  // fichier.
  const lignesDonnees = lines.length;

  // Une troncature ne doit JAMAIS être muette : elle se voit dans le fichier,
  // dans Sentry, et dans le journal RGPD (plus bas).
  if (tronque) {
    const avertissement =
      `EXPORT TRONQUÉ à ${PLAFOND_EXPORT} lignes — ` +
      `le fichier est INCOMPLET. Restreindre la plage de dates ou les filtres.`;
    lines.push(escape(`### ${avertissement}`));
    Sentry.captureMessage(`[submissions:export] ${avertissement}`, "warning");
  }

  // Une coordonnée non déchiffrée non plus : sans cette ligne, l'export passerait pour complet.
  if (illisibles > 0) {
    lines.push(
      escape(
        `### ${illisibles} coordonnée(s) n'ont pas pu être lues et portent la mention « ${VALEUR_ILLISIBLE} ».`,
      ),
    );
  }

  if (ecarteesSansLecture > 0) {
    lines.push(
      escape(
        `### Recherche INCOMPLÈTE : ${ecarteesSansLecture} demande(s) absente(s) de ce fichier ont une coordonnée illisible et n'ont pas pu être comparées.`,
      ),
    );
  }

  // Journal d'audit RGPD — écrit APRÈS la lecture pour pouvoir consigner ce qui
  // a réellement été rendu (nombre de lignes, troncature éventuelle). Il ne
  // portait que trois filtres sur onze : il ne permettait pas de dire de quel
  // extrait une demande d'accès avait fait l'objet.
  await prisma.activityLog.create({
    data: {
      adminUserId: session.userId,
      action: "submission.exported",
      targetType: "submission",
      changes: {
        ...exportedScope(parsed),
        lignes: lignesDonnees,
        tronque,
        ...(illisibles > 0 ? { illisibles } : {}),
        ...(ecarteesSansLecture > 0 ? { ecarteesSansLecture } : {}),
      },
      ipAddress: await getClientIp(),
    },
  });

  // BOM UTF-8 + CRLF (Windows Excel friendly)
  const csv = "﻿" + headers.join(";") + "\r\n" + lines.join("\r\n");
  const filename = `axion-ia-submissions-${new Date().toISOString().slice(0, 10)}.csv`;

  return { filename, csv };
}
