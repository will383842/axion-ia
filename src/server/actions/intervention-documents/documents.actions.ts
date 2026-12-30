// Documents interventions — Server Actions (upload presigned R2 + versioning).
//
// Flux d'une nouvelle version (orchestré côté client) :
//   1. prepareUploadAction(source) → crée/réutilise le doc + un brouillon de
//      version, renvoie une URL signée PUT R2 + la clé.
//   2. le navigateur PUT le fichier directement sur R2 (gros .pptx OK).
//   3. attachFileAction → enregistre la clé sur la version brouillon.
//   4. (option : refaire 1-3 pour le PDF figé)
//   5. publishVersionAction(changeNote) → publie : version immuable courante.
//
// RBAC : write = editor+ (dépôt) ; publish = admin+ (publication).

"use server";

import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  getSignedUploadUrlR2,
  deleteFromR2,
  isR2Configured,
  enteteObjetR2,
  fluxObjetGeneralR2,
} from "@/lib/r2-storage";
import { verifierFluxAuDepot } from "@/server/careers/cv-storage";
import { signalerAccepteSansControle } from "@/server/securite/alertes-fichiers";
import { logActivity } from "@/server/intervention-documents/activity-log";
import { buildR2Key } from "@/server/intervention-documents/keys";
import { notifyNewVersion } from "@/server/intervention-documents/notifications";
import { getSlot, type InterventionFamille } from "@/content/intervention-documents-catalog";
import { requireAdminWrite, requireAdminPublish } from "./_guards";
import { archivageDocumentsOrganismeActif } from "@/server/documents-organisme/documents-organisme";

const FAMILLES = ["formation", "un_a_un", "audit"] as const;
const KINDS = ["source", "pdf"] as const;

const prepareSchema = z.object({
  interventionSlug: z.string().min(1).max(80),
  famille: z.enum(FAMILLES),
  slot: z.string().min(1).max(80),
  kind: z.enum(KINDS),
  filename: z.string().min(1).max(260),
  contentType: z.string().min(1).max(160),
});

type PrepareUploadResult =
  | {
      ok: true;
      documentId: string;
      versionId: string;
      version: number;
      kind: "source" | "pdf";
      key: string;
      uploadUrl: string;
    }
  | { ok: false; error: string };

/** Étape 1 : prépare le dépôt — doc + brouillon de version + URL signée PUT. */
export async function prepareUploadAction(raw: unknown): Promise<PrepareUploadResult> {
  const session = await requireAdminWrite();
  const parsed = prepareSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Paramètres invalides." };
  const { interventionSlug, famille, slot, kind, filename, contentType } = parsed.data;

  if (!isR2Configured()) return { ok: false, error: "Stockage R2 non configuré." };

  const slotDef = getSlot(famille as InterventionFamille, slot);
  if (!slotDef) return { ok: false, error: "Slot inconnu pour cette famille." };
  if (slotDef.generatedOnly) {
    return { ok: false, error: "Ce document est généré par le Formation Engine (pas d'upload)." };
  }

  // Upsert du document (slot logique).
  const doc = await prisma.interventionDocument.upsert({
    where: { interventionSlug_slot: { interventionSlug, slot } },
    create: {
      interventionSlug,
      famille,
      categorie: slotDef.categorie,
      slot,
      titre: slotDef.titre,
      visibilite: slotDef.visibilite,
      source: "upload",
    },
    update: {},
    include: { versions: { orderBy: { version: "desc" }, take: 1 } },
  });

  // Brouillon de version : on réutilise celui en cours, sinon on en crée un.
  let draft = await prisma.interventionDocumentVersion.findFirst({
    where: { documentId: doc.id, statut: "brouillon" },
  });
  if (!draft) {
    const nextVersion = (doc.versions[0]?.version ?? 0) + 1;
    draft = await prisma.interventionDocumentVersion.create({
      data: { documentId: doc.id, version: nextVersion, statut: "brouillon" },
    });
  }

  const ext = filename.includes(".") ? filename.split(".").pop()! : "bin";
  const key = buildR2Key(interventionSlug, slot, draft.version, kind, ext);
  let uploadUrl: string;
  try {
    uploadUrl = await getSignedUploadUrlR2(key, contentType);
  } catch {
    return { ok: false, error: "Impossible de générer l'URL d'upload." };
  }

  await logActivity({
    action: "documents-interventions.upload.prepare",
    targetType: "InterventionDocumentVersion",
    targetId: draft.id,
    changes: { interventionSlug, slot, kind, version: draft.version },
    session,
  });

  return {
    ok: true,
    documentId: doc.id,
    versionId: draft.id,
    version: draft.version,
    kind,
    key,
    uploadUrl,
  };
}

const attachSchema = z.object({
  versionId: z.string().uuid(),
  kind: z.enum(KINDS),
  key: z.string().min(1).max(400),
  sizeBytes: z
    .number()
    .int()
    .nonnegative()
    .max(500 * 1024 * 1024),
  sourceFormat: z.string().max(10).optional(),
});

/** Étape 3 : enregistre la clé R2 sur la version brouillon après le PUT. */
export async function attachFileAction(raw: unknown): Promise<{ ok: boolean; error?: string }> {
  await requireAdminWrite();
  const parsed = attachSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Paramètres invalides." };
  const { versionId, kind, key, sizeBytes, sourceFormat } = parsed.data;

  const version = await prisma.interventionDocumentVersion.findUnique({ where: { id: versionId } });
  if (!version) return { ok: false, error: "Version introuvable." };
  if (version.statut !== "brouillon") return { ok: false, error: "Version déjà publiée." };

  // Publiée entre la lecture et l'écriture : le fichier ne s'ajoute pas sans contrôle.
  const { count } = await prisma.interventionDocumentVersion.updateMany({
    where: { id: versionId, statut: "brouillon" },
    data:
      kind === "source"
        ? { sourceKey: key, sourceSizeBytes: sizeBytes, sourceFormat: sourceFormat ?? null }
        : { pdfKey: key, pdfSizeBytes: sizeBytes },
  });
  if (count === 0) return { ok: false, error: "Version déjà publiée." };
  return { ok: true };
}

const publishSchema = z.object({
  versionId: z.string().uuid(),
  changeNote: z.string().max(2000).optional(),
});

const CIRCUIT_ANTIVIRUS = "document d'intervention publié en console";

type FichiersBrouillon = {
  sourceKey: string | null;
  sourceSizeBytes: number;
  pdfKey: string | null;
  pdfSizeBytes: number;
};

const BROUILLON_CHANGE =
  "Le brouillon a changé pendant le contrôle (nouveau dépôt ou publication). Réessayez.";

/** La version n'est écrite que si le brouillon est resté celui qui a été lu avant l'analyse. */
function brouillonLu(id: string, v: FichiersBrouillon) {
  const { sourceKey, sourceSizeBytes, pdfKey, pdfSizeBytes } = v;
  return { id, statut: "brouillon" as const, sourceKey, sourceSizeBytes, pdfKey, pdfSizeBytes };
}

/** Les fichiers d'un brouillon à l'antivirus (sous interrupteur) ; ne lève jamais. */
async function controlerFichiers(sourceKey: string | null, pdfKey: string | null) {
  // Un nouveau dépôt de même format réécrit le même objet : son empreinte est retenue.
  const analyses = new Map<string, string>();
  const resultats = await Promise.all(
    (
      [
        ["source", sourceKey],
        ["pdf", pdfKey],
      ] as const
    ).map(async ([kind, key]) => {
      if (!key) return null;
      let tropGros = false;
      const etat = await verifierFluxAuDepot(
        async () => {
          const entete = await enteteObjetR2(key);
          if (!entete) throw new Error("objet absent");
          analyses.set(key, entete.etag);
          return fluxObjetGeneralR2(key, entete.etag);
        },
        CIRCUIT_ANTIVIRUS,
        undefined,
        () => {
          tropGros = true;
        },
      );
      return { kind, etat, tropGros };
    }),
  );
  const faits = resultats.filter((r) => r !== null);
  return {
    refuses: faits.filter((r) => r.etat === "infecte").map((r) => r.kind),
    muet: faits.some((r) => r.etat === "muet" && !r.tropGros),
    tropGros: faits.some((r) => r.etat === "muet" && r.tropGros),
    /** Faux si un des objets analysés a été réécrit depuis. */
    async objetsInchanges(): Promise<boolean> {
      for (const [key, etag] of analyses) {
        const entete = await enteteObjetR2(key).catch(() => undefined);
        // Stockage qui ne répond pas : ne bloque pas la publication.
        if (entete !== undefined && entete?.etag !== etag) return false;
      }
      return true;
    },
  };
}

/** Étape 5 : publie la version brouillon (devient la version courante). */
export async function publishVersionAction(
  raw: unknown,
): Promise<{ ok: boolean; error?: string; version?: number; avertissement?: string }> {
  const session = await requireAdminPublish();
  const parsed = publishSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Paramètres invalides." };
  const { versionId, changeNote } = parsed.data;

  const version = await prisma.interventionDocumentVersion.findUnique({
    where: { id: versionId },
    include: { document: true },
  });
  if (!version) return { ok: false, error: "Version introuvable." };
  if (version.statut !== "brouillon") return { ok: false, error: "Version déjà publiée." };
  if (!version.sourceKey && !version.pdfKey) {
    return { ok: false, error: "Aucun fichier déposé sur cette version." };
  }

  const controle = await controlerFichiers(version.sourceKey, version.pdfKey);
  if (!(await controle.objetsInchanges())) return { ok: false, error: BROUILLON_CHANGE };
  if (controle.refuses.length > 0) {
    // Le fichier refusé est détaché du brouillon, sans être effacé : un nouveau dépôt repart propre.
    const { count } = await prisma.interventionDocumentVersion.updateMany({
      where: brouillonLu(versionId, version),
      data: {
        ...(controle.refuses.includes("source") ? { sourceKey: null, sourceFormat: null } : {}),
        ...(controle.refuses.includes("pdf") ? { pdfKey: null } : {}),
      },
    });
    if (count === 0) return { ok: false, error: BROUILLON_CHANGE };
    await logActivity({
      action: "documents-interventions.version.refus_antivirus",
      targetType: "InterventionDocumentVersion",
      targetId: versionId,
      changes: { documentId: version.documentId, fichiers: controle.refuses },
      session,
    });
    const noms = controle.refuses.map((k) => (k === "pdf" ? "le PDF" : "la source")).join(" et ");
    return {
      ok: false,
      error: `L'antivirus a refusé ${noms} : la version n'est pas publiée. Déposez un autre fichier.`,
    };
  }

  const previousCurrentId = version.document.currentVersionId;

  const publiee = await prisma.$transaction(async (tx) => {
    const { count } = await tx.interventionDocumentVersion.updateMany({
      where: brouillonLu(versionId, version),
      data: {
        statut: "publie",
        changeNote: changeNote ?? null,
        publishedAt: new Date(),
        publishedById: session.userId,
      },
    });
    if (count === 0) return false;
    if (previousCurrentId && previousCurrentId !== versionId) {
      await tx.interventionDocumentVersion.update({
        where: { id: previousCurrentId },
        data: { statut: "archive" },
      });
    }
    await tx.interventionDocument.update({
      where: { id: version.documentId },
      data: { currentVersionId: versionId },
    });
    return true;
  });
  if (!publiee) return { ok: false, error: BROUILLON_CHANGE };

  await logActivity({
    action: "documents-interventions.version.publish",
    targetType: "InterventionDocumentVersion",
    targetId: versionId,
    changes: {
      documentId: version.documentId,
      version: version.version,
      changeNote: changeNote ?? null,
    },
    session,
  });

  // La marque précède l'e-mail : le fichier part en ayant été signalé comme non contrôlé.
  if (controle.muet || controle.tropGros) {
    await signalerAccepteSansControle(
      CIRCUIT_ANTIVIRUS,
      { type: "InterventionDocumentVersion", id: versionId },
      { dejaSignale: !controle.muet },
    );
  }

  // Notifie les destinataires e-mail (fail-soft : ne bloque jamais la publication).
  await notifyNewVersion(versionId).catch(() => undefined);

  return {
    ok: true,
    version: version.version,
    ...(controle.muet || controle.tropGros
      ? {
          avertissement: `Version publiée. ${
            controle.muet
              ? "Antivirus sans réponse"
              : "Fichier trop gros pour l'antivirus, ou envoi coupé"
          } : fichier accepté sans contrôle, c'est signalé à l'équipe.`,
        }
      : {}),
  };
}

const discardSchema = z.object({ versionId: z.string().uuid() });

/** Annule un brouillon non publié (+ purge best-effort des fichiers R2). */
export async function discardDraftAction(raw: unknown): Promise<{ ok: boolean; error?: string }> {
  const session = await requireAdminWrite();
  const parsed = discardSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Paramètres invalides." };
  const version = await prisma.interventionDocumentVersion.findUnique({
    where: { id: parsed.data.versionId },
  });
  if (!version) return { ok: false, error: "Version introuvable." };
  if (version.statut !== "brouillon")
    return { ok: false, error: "Seul un brouillon peut être annulé." };

  // CHANTIER QNC, L13 — archivage allumé : on n'efface ni la ligne ni les
  // fichiers R2. Le brouillon est ARCHIVÉ (il n'a jamais été la version
  // courante) ; son numéro reste pris, le dépôt suivant prend le suivant.
  if (await archivageDocumentsOrganismeActif()) {
    await prisma.interventionDocumentVersion.update({
      where: { id: version.id },
      data: { statut: "archive" },
    });
    await logActivity({
      action: "documents-interventions.version.brouillon_archive",
      targetType: "InterventionDocumentVersion",
      targetId: version.id,
      changes: { documentId: version.documentId, version: version.version },
      session,
    });
    return { ok: true };
  }

  for (const key of [version.sourceKey, version.pdfKey]) {
    if (key && isR2Configured()) {
      try {
        await deleteFromR2(key);
      } catch {
        /* fail-soft : purge R2 non bloquante */
      }
    }
  }
  await prisma.interventionDocumentVersion.delete({ where: { id: version.id } });
  return { ok: true };
}
