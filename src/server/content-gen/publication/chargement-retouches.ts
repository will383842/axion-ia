/**
 * Chargement des retouches avant le « Rattrapage » (fiches approuvées jamais publiées).
 *
 * Remplace, en base, le texte en attente d'une fiche approuvée non publiée. RIEN n'est publié ni enfilé :
 * on n'écrit que dans `ContentGenJob.outputJsonRaw` (le contenu que le rattrapage publiera ensuite) ou, pour
 * un écartement, dans `ReviewQueue.status` / `reviewNotes`. Jamais de suppression.
 *
 * Module SANS « use server » (la Server Action est dans `actions/content-gen/chargement-retouches.ts`).
 *
 * Sûreté :
 *  - toute entrée est vérifiée d'abord (`apercevoir`) : fiche existante, `approved`, non promue, aucun
 *    Article pour son job. Une entrée en défaut est REFUSÉE seule, sans toucher les autres ;
 *  - `status` et `reviewedAt` ne sont jamais modifiés par une retouche (le rattrapage garde son délai de grâce) ;
 *  - idempotent : rejouer une retouche réécrit les mêmes valeurs ; rejouer un écartement ne change rien ;
 *  - le journal reçoit l'identifiant seulement, jamais le texte.
 */
import { z } from "zod";
import type { Prisma } from "../../../../prisma/generated/client";

export const PLAFOND_ENTREES = 60;
export const PLAFOND_TEXTE = 200_000;
export const NOTE_ECARTEMENT = "écarté rattrapage 17/12 décision Will";

/**
 * Champs d'`outputJsonRaw` que la publication lit ET qui dérivent du corps : vidés à chaque retouche pour
 * ne jamais publier l'ancien texte. (`bodyText` : la publication tolère le vide ; les autres : cf. PR.)
 */
export const CHAMPS_DERIVES_VIDES = [
  "bodyText",
  "directAnswer",
  "faqJson",
  "faq",
  "keyTakeaway",
  "metaDescription",
  "wordCount",
  "readingTimeMinutes",
] as const;

export const entreeSchema = z.object({
  id: z.string().min(1).max(100),
  verdict: z.enum(["GARDER", "RETOUCHE", "ECARTER", "ECARTER_DOUBLON"]),
  texte_corrige: z.string().max(PLAFOND_TEXTE).optional(),
  titre: z.string().max(255).optional(),
  raison: z.string().max(1000).optional(),
});
export const entreesSchema = z.array(entreeSchema).max(PLAFOND_ENTREES);
export type EntreeRetouche = z.infer<typeof entreeSchema>;

export type ActionPrevue = "remplacer le texte" | "écarter" | "garder" | "déjà écarté" | "refusée";

export interface LigneApercu {
  id: string;
  action: ActionPrevue;
  probleme: string | null;
}

export interface BilanChargement {
  lignes: LigneApercu[];
  /** Entrées réellement écrites (mode appliquer ; 0 en aperçu). */
  ecrites: number;
  /** Aperçu sans aucun problème : le bouton « Appliquer » peut s'ouvrir. */
  sansProbleme: boolean;
}

interface FicheLue {
  id: string;
  jobId: string;
  status: string;
  promotedToTier1At: Date | null;
  reviewNotes: string | null;
  job: { outputJsonRaw: unknown };
}

export interface LectureChargement {
  reviewQueue: {
    findMany(args: {
      where: { id: { in: string[] } };
      select: {
        id: true;
        jobId: true;
        status: true;
        promotedToTier1At: true;
        reviewNotes: true;
        job: { select: { outputJsonRaw: true } };
      };
    }): Promise<FicheLue[]>;
    updateMany(args: {
      where: { id: string; status: "approved"; promotedToTier1At: null };
      data: { status: "rejected"; reviewNotes: string };
    }): Promise<{ count: number }>;
  };
  article: {
    findMany(args: {
      where: { generatedByJobId: { in: string[] } };
      select: { generatedByJobId: true };
    }): Promise<Array<{ generatedByJobId: string | null }>>;
  };
  contentGenJob: {
    update(args: {
      where: { id: string };
      data: { outputJsonRaw: Prisma.InputJsonValue };
    }): Promise<unknown>;
  };
}

export interface PortChargement extends LectureChargement {
  $transaction<T>(fn: (tx: LectureChargement) => Promise<T>): Promise<T>;
}

export interface DepsChargement {
  /** Une ligne de journal par entrée écrite : l'identifiant seulement, jamais le texte. */
  journal?: (id: string, action: ActionPrevue) => Promise<void>;
}

export function lireEntrees(brut: unknown): EntreeRetouche[] {
  const json = typeof brut === "string" ? (JSON.parse(brut) as unknown) : brut;
  return entreesSchema.parse(json);
}

function estObjet(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

/** Fusion : garde TOUTES les autres clés ; remplace le corps (et le titre) ; vide les champs dérivés. */
export function fusionnerRetouche(raw: unknown, e: EntreeRetouche): Record<string, unknown> {
  const fusion: Record<string, unknown> = { ...(estObjet(raw) ? raw : {}) };
  for (const cle of CHAMPS_DERIVES_VIDES) delete fusion[cle];
  fusion["bodyHtml"] = e.texte_corrige;
  if (e.titre !== undefined && e.titre.trim().length > 0) fusion["title"] = e.titre;
  return fusion;
}

function evaluer(
  e: EntreeRetouche,
  fiche: FicheLue | undefined,
  publies: Set<string | null>,
  vues: Set<string>,
): LigneApercu {
  const refus = (probleme: string): LigneApercu => ({ id: e.id, action: "refusée", probleme });
  if (vues.has(e.id)) return refus("identifiant en double dans la liste");
  vues.add(e.id);
  if (!fiche) return refus("fiche introuvable");
  if (publies.has(fiche.jobId)) return refus("déjà publiée : non touchée");
  const ecartement = e.verdict === "ECARTER" || e.verdict === "ECARTER_DOUBLON";
  if (ecartement && fiche.status === "rejected" && fiche.reviewNotes?.startsWith(NOTE_ECARTEMENT)) {
    return { id: e.id, action: "déjà écarté", probleme: null };
  }
  if (fiche.status !== "approved") return refus(`non approuvée (état « ${fiche.status} »)`);
  if (fiche.promotedToTier1At !== null) return refus("déjà promue : non touchée");
  if (e.verdict === "GARDER") return { id: e.id, action: "garder", probleme: null };
  if (ecartement) return { id: e.id, action: "écarter", probleme: null };
  if (!e.texte_corrige || e.texte_corrige.trim().length === 0) {
    return refus("texte corrigé absent pour une retouche");
  }
  return { id: e.id, action: "remplacer le texte", probleme: null };
}

async function evaluerTout(db: LectureChargement, entrees: EntreeRetouche[]) {
  const ids = [...new Set(entrees.map((e) => e.id))];
  const fiches = await db.reviewQueue.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      jobId: true,
      status: true,
      promotedToTier1At: true,
      reviewNotes: true,
      job: { select: { outputJsonRaw: true } },
    },
  });
  const parId = new Map(fiches.map((f) => [f.id, f]));
  const articles =
    fiches.length === 0
      ? []
      : await db.article.findMany({
          where: { generatedByJobId: { in: fiches.map((f) => f.jobId) } },
          select: { generatedByJobId: true },
        });
  const publies = new Set(articles.map((a) => a.generatedByJobId));
  const vues = new Set<string>();
  const lignes = entrees.map((e) => evaluer(e, parId.get(e.id), publies, vues));
  return { lignes, parId };
}

function bilan(lignes: LigneApercu[], ecrites: number): BilanChargement {
  return { lignes, ecrites, sansProbleme: lignes.every((l) => l.probleme === null) };
}

/** Aperçu : AUCUNE écriture. */
export async function apercevoirRetouches(
  db: LectureChargement,
  brut: unknown,
): Promise<BilanChargement> {
  const entrees = lireEntrees(brut);
  const { lignes } = await evaluerTout(db, entrees);
  return bilan(lignes, 0);
}

/**
 * Applique les entrées sans problème ; les autres sont refusées et rapportées. Chaque écriture revérifie
 * l'état dans sa transaction (une fiche publiée entre-temps n'est jamais touchée).
 */
export async function appliquerRetouches(
  db: PortChargement,
  brut: unknown,
  deps: DepsChargement = {},
): Promise<BilanChargement> {
  const entrees = lireEntrees(brut);
  const { lignes } = await evaluerTout(db, entrees);
  let ecrites = 0;
  for (let i = 0; i < entrees.length; i++) {
    const e = entrees[i]!;
    const ligne = lignes[i]!;
    if (ligne.probleme !== null || ligne.action === "garder" || ligne.action === "déjà écarté") {
      continue;
    }
    const ok = await db.$transaction(async (tx) => {
      const { lignes: recheck, parId } = await evaluerTout(tx, [e]);
      const l = recheck[0]!;
      if (l.probleme !== null) {
        lignes[i] = l;
        return false;
      }
      if (l.action === "écarter") {
        const note = e.raison ? `${NOTE_ECARTEMENT} — ${e.raison}` : NOTE_ECARTEMENT;
        const r = await tx.reviewQueue.updateMany({
          where: { id: e.id, status: "approved", promotedToTier1At: null },
          data: { status: "rejected", reviewNotes: note },
        });
        return r.count === 1;
      }
      const fiche = parId.get(e.id)!;
      await tx.contentGenJob.update({
        where: { id: fiche.jobId },
        data: {
          outputJsonRaw: fusionnerRetouche(fiche.job.outputJsonRaw, e) as Prisma.InputJsonValue,
        },
      });
      return true;
    });
    if (ok) {
      ecrites++;
      await deps.journal?.(e.id, ligne.action);
    }
  }
  return bilan(lignes, ecrites);
}
