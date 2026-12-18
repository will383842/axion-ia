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
 *  - fiche verrouillée (FOR UPDATE) pendant la revérification et l'écriture ;
 *  - le journal reçoit l'identifiant seulement, jamais le texte.
 */
import { z } from "zod";
import type { Prisma } from "../../../../prisma/generated/client";
import { controlerSurfacePublication, resumerViolations } from "../quality/barrieres-publication";
import { financementPublicAutoriseAujourdhui } from "../quality/doctrine-check";
import { countWords } from "../shared/meta-length";
import { texteDuCorps } from "../shared/sources-et-chapo";

export const PLAFOND_ENTREES = 60;
export const PLAFOND_TEXTE = 200_000;
export const NOTE_ECARTEMENT = "écarté lors du rattrapage (chargement de retouches)";

/**
 * Champs d'`outputJsonRaw` calculés depuis le corps : recalculés à chaque retouche (jamais vidés).
 * `metaDescription`, `directAnswer`, `faqJson`/`faq` et `keyTakeaway` ne sont PAS dans cette liste :
 * ils sont remplacés si l'entrée les fournit, sinon conservés avec un avertissement.
 */
export const CHAMPS_RECALCULES = ["bodyText", "wordCount", "readingTimeMinutes"] as const;

export const entreeSchema = z.object({
  id: z.string().min(1).max(100),
  verdict: z.enum(["GARDER", "RETOUCHE", "ECARTER", "ECARTER_DOUBLON"]),
  texte_corrige: z.string().max(PLAFOND_TEXTE).optional(),
  titre: z.string().max(255).optional(),
  raison: z.string().max(1000).optional(),
  // Facultatifs : `.trim().min(1)` pour qu'une chaîne vide n'efface pas l'existant (absent = conservé).
  meta_description: z.string().trim().min(1).max(300).optional(),
  reponse_directe: z.string().trim().min(1).max(2000).optional(),
  faq: z
    .array(
      z.object({
        question: z.string().trim().min(1).max(500),
        answer: z.string().trim().min(1).max(3000),
      }),
    )
    .max(20)
    .optional(),
  point_cle: z.string().trim().min(1).max(1000).optional(),
});
export const entreesSchema = z.array(entreeSchema).max(PLAFOND_ENTREES);
export type EntreeRetouche = z.infer<typeof entreeSchema>;

export type ActionPrevue = "remplacer le texte" | "écarter" | "garder" | "déjà écarté" | "refusée";

export interface LigneApercu {
  id: string;
  action: ActionPrevue;
  probleme: string | null;
  /** Ce qui est conservé tel quel faute de champ fourni : à relire avant le rattrapage. */
  avertissements: string[];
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
  reviewedBy?: string | null;
  job: { outputJsonRaw: unknown; contentType?: string };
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
        reviewedBy: true;
        job: { select: { outputJsonRaw: true; contentType: true } };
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

export interface LectureVerrouillable extends LectureChargement {
  /** Verrou de ligne (`SELECT … FOR UPDATE`) sur la fiche, tenu jusqu'à la fin de la transaction. */
  verrouiller(reviewQueueId: string): Promise<void>;
}

export interface PortChargement extends LectureChargement {
  $transaction<T>(fn: (tx: LectureVerrouillable) => Promise<T>): Promise<T>;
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

function present(v: unknown): boolean {
  if (typeof v === "string") return v.trim().length > 0;
  if (Array.isArray(v)) return v.length > 0;
  return v !== undefined && v !== null;
}

/**
 * Fusion : garde TOUTES les autres clés ; remplace le corps (et le titre, avec suppression du
 * `metaTitle` s'il change) ; recalcule bodyText / wordCount / readingTimeMinutes ; remplace
 * metaDescription, directAnswer, faq, keyTakeaway seulement si l'entrée les fournit (sinon
 * l'existant est conservé et signalé).
 */
export function fusionnerRetouche(
  raw: unknown,
  e: EntreeRetouche,
): { fusion: Record<string, unknown>; avertissements: string[] } {
  const fusion: Record<string, unknown> = { ...(estObjet(raw) ? raw : {}) };
  const avertissements: string[] = [];
  const corps = e.texte_corrige ?? "";
  fusion["bodyHtml"] = corps;
  if (e.titre !== undefined && e.titre.trim().length > 0) {
    if (e.titre !== fusion["title"]) delete fusion["metaTitle"];
    fusion["title"] = e.titre;
  }
  const texte = texteDuCorps(corps);
  const mots = countWords(texte);
  fusion["bodyText"] = texte;
  fusion["wordCount"] = mots;
  fusion["readingTimeMinutes"] = Math.max(1, Math.round(mots / 200));

  if (e.meta_description !== undefined) fusion["metaDescription"] = e.meta_description;
  else if (present(fusion["metaDescription"])) {
    avertissements.push("meta_description absente : ancienne description conservée");
  }
  if (e.reponse_directe !== undefined) fusion["directAnswer"] = e.reponse_directe;
  else if (present(fusion["directAnswer"])) {
    avertissements.push("reponse_directe absente : ancienne réponse directe conservée");
  }
  if (e.faq !== undefined) {
    // Les générateurs écrivent `faq` (lu par sortieDepuisJson) ; le worker publie `faqJson ?? faq` :
    // on supprime `faqJson`, sinon l'ancienne valeur l'emporterait sur la FAQ fournie.
    fusion["faq"] = e.faq;
    delete fusion["faqJson"];
  } else if (present(fusion["faqJson"]) || present(fusion["faq"])) {
    avertissements.push("faq absente : ancienne FAQ conservée");
  }
  if (e.point_cle !== undefined) fusion["keyTakeaway"] = e.point_cle;
  else if (present(fusion["keyTakeaway"])) {
    avertissements.push("point_cle absent : ancien point clé conservé");
  }
  return { fusion, avertissements };
}

function evaluer(
  e: EntreeRetouche,
  fiche: FicheLue | undefined,
  publies: Set<string | null>,
  vues: Set<string>,
): LigneApercu {
  const refus = (probleme: string): LigneApercu => ({
    id: e.id,
    action: "refusée",
    probleme,
    avertissements: [],
  });
  const ok = (action: ActionPrevue, avertissements: string[] = []): LigneApercu => ({
    id: e.id,
    action,
    probleme: null,
    avertissements,
  });
  if (vues.has(e.id)) return refus("identifiant en double dans la liste");
  vues.add(e.id);
  if (!fiche) return refus("fiche introuvable");
  if (publies.has(fiche.jobId)) return refus("déjà publiée : non touchée");
  const ecartement = e.verdict === "ECARTER" || e.verdict === "ECARTER_DOUBLON";
  if (ecartement && fiche.status === "rejected" && fiche.reviewNotes?.startsWith(NOTE_ECARTEMENT)) {
    return ok("déjà écarté");
  }
  if (fiche.status !== "approved") return refus(`non approuvée (état « ${fiche.status} »)`);
  if (fiche.promotedToTier1At !== null) return refus("déjà promue : non touchée");
  if (e.verdict === "GARDER") return ok("garder");
  if (ecartement) return ok("écarter");
  if (!e.texte_corrige || e.texte_corrige.trim().length === 0) {
    return refus("texte corrigé absent pour une retouche");
  }
  // Seule la doctrine de surface est rejouée ici (et par le worker à la publication). Si la fiche porte
  // un `reviewedBy` (approbation humaine), le worker saute la preuve de fact-check et les gardes
  // liens/chiffres, mais aussi la relecture obligatoire, la garde Plan 365, la garde Journée IA et
  // le contrôle d'honnêteté des études de cas (content-publish-worker.ts : `!review.reviewedBy`).
  // Le texte collé n'y est alors plus revérifié, d'où l'avertissement ci-dessous.
  // `reviewedBy` et `status` restent intacts.
  // Course possible avec une publication en cours : le verrou porte sur `review_queue`, pas sur le job ;
  // une publication déjà lancée peut avoir lu l'ancien texte (l'Article, une fois créé, refuse ensuite).
  const { fusion, avertissements } = fusionnerRetouche(fiche.job.outputJsonRaw, e);
  const violations = controlerSurfacePublication(fusion, {
    actualite: fiche.job.contentType === "blog_from_rss",
    financementPublicAutorise: financementPublicAutoriseAujourdhui(),
  });
  if (violations.length > 0) {
    return refus(`interdit de doctrine : ${resumerViolations(violations)}`);
  }
  if (fiche.reviewedBy) {
    avertissements.push(
      "fiche déjà relue par un humain : le worker ne rejoue ni fact-check ni gardes liens/chiffres sur ce texte, à relire soi-même",
    );
  }
  return ok("remplacer le texte", avertissements);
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
      reviewedBy: true,
      job: { select: { outputJsonRaw: true, contentType: true } },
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
      await tx.verrouiller(e.id);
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
          outputJsonRaw: fusionnerRetouche(fiche.job.outputJsonRaw, e)
            .fusion as Prisma.InputJsonValue,
        },
      });
      return true;
    });
    if (ok) {
      ecrites++;
      try {
        await deps.journal?.(e.id, ligne.action);
      } catch {
        // Le journal ne défait jamais une écriture déjà faite.
      }
    }
  }
  return bilan(lignes, ecrites);
}
