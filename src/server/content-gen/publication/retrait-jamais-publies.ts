/**
 * Anciens articles jamais publiés : sélection et retrait « pour de bon ».
 *
 * Aucune ligne n'est effacée (comptabilité des dépenses, règle des suppressions) : la fiche passe
 * `rejected`, la tâche `cancelled`, et son `outputJsonRaw` est réduit au titre, au type, au mot-clé
 * visé et à la marque de `retrait-marque.ts`. Erreurs, coûts, dates, campagne, journaux et
 * citations ne bougent pas.
 *
 * Échec FERMÉ : Redis illisible, liste changée ou compte différent = rien ne se fait.
 * Module SANS « use server » ; les droits sont contrôlés par l'action appelante.
 */
import { createHash } from "node:crypto";
import type { Prisma, PrismaClient } from "../../../../prisma/generated/client";
import { empreinteSortie } from "../porte-qualite/empreinte";
import { contexteDuBrouillon } from "../queue/contexte-brouillon";
import { motCleDuJob } from "../queue/mot-cle-du-job";
import { extractJobTitle } from "../shared/admin-labels";
import { adresseFinale } from "./adresse-finale";
import { publicationEnVol } from "./enfiler-publication";
import { CLE_RETIRE, PLAFOND_RETRAIT, PREFIXE_NOTE_RETRAIT } from "./retrait-marque";

export { PLAFOND_RETRAIT };

export const AGE_MIN_RETRAIT_JOURS = 14;
/** Fiches approuvées lues au plus (la file n'a jamais approché ce volume). */
const LECTURE_MAX = 2000;
const STATUTS_JOB = ["needs_review", "approved", "publishing"] as const;

export type BaseRetrait = Pick<
  PrismaClient,
  "reviewQueue" | "contentGenJob" | "article" | "fAQ" | "articleTranslation" | "articleSlugHistory"
>;
export type BaseRetraitTransactionnelle = BaseRetrait & Pick<PrismaClient, "$transaction">;

export interface DepsRetrait {
  /** Publication en cours ou en file ; lève si Redis ne répond pas. */
  readonly enVol?: (reviewId: string) => Promise<boolean>;
  readonly maintenant?: Date;
}

export interface CandidatRetrait {
  readonly reviewId: string;
  readonly jobId: string;
  readonly titre: string;
  readonly type: string;
  readonly date: Date;
}

export interface ListeRetrait {
  /** Au plus `PLAFOND_RETRAIT`, les plus anciennes approbations d'abord. */
  readonly lignes: ReadonlyArray<CandidatRetrait>;
  readonly total: number;
  /** Tous les identifiants de tâches candidates (au-delà du plafond aussi). */
  readonly jobIds: ReadonlyArray<string>;
  /** Empreinte de `lignes` : identités, textes et dernière écriture de chaque tâche. */
  readonly empreinte: string;
}

const objet = (v: unknown): Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

const texte = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v : null);

const avant = (maintenant: Date): Date =>
  new Date(maintenant.getTime() - AGE_MIN_RETRAIT_JOURS * 86_400_000);

function conditionJob(maintenant: Date) {
  return {
    status: { in: [...STATUTS_JOB] },
    createdAt: { lt: avant(maintenant) },
    outputBlogPostId: null,
  } satisfies Prisma.ContentGenJobWhereInput;
}

function conditionFiche(maintenant: Date) {
  return {
    status: "approved" as const,
    promotedToTier1At: null,
    reviewedAt: { lt: avant(maintenant) },
    job: { is: conditionJob(maintenant) },
  } satisfies Prisma.ReviewQueueWhereInput;
}

/** Ce qui reste de la sortie : titre, type, mot-clé visé, marque. */
export function sortieReduite(job: {
  readonly contentType: string;
  readonly inputPayload: unknown;
  readonly outputJsonRaw: unknown;
}): Record<string, string | true> {
  const entree = objet(job.inputPayload);
  const sortie = objet(job.outputJsonRaw);
  const titre = extractJobTitle(sortie);
  const motCle =
    texte(contexteDuBrouillon(sortie).resolvedKeyword) ??
    texte(entree.primaryKeyword) ??
    motCleDuJob(job.contentType, entree, sortie);
  return {
    ...(titre ? { title: titre } : {}),
    contentType: job.contentType,
    ...(motCle ? { primaryKeyword: motCle } : {}),
    [CLE_RETIRE]: true,
  };
}

/** Candidates d'après la base seule (sans la file de publication). */
/** Ce qu'une retouche change : l'identité, le texte, la dernière écriture de la tâche. */
function signature(f: {
  readonly id: string;
  readonly job: { readonly id: string; readonly updatedAt: Date; readonly outputJsonRaw: unknown };
}) {
  return [f.id, f.job.id, empreinteSortie(f.job.outputJsonRaw), f.job.updatedAt.toISOString()];
}

async function lireCandidatesEnBase(db: BaseRetrait, maintenant: Date) {
  const fiches = await db.reviewQueue.findMany({
    where: conditionFiche(maintenant),
    select: {
      id: true,
      reviewNotes: true,
      job: {
        select: {
          id: true,
          contentType: true,
          createdAt: true,
          updatedAt: true,
          inputPayload: true,
          outputJsonRaw: true,
        },
      },
    },
    orderBy: [{ reviewedAt: "asc" }, { id: "asc" }],
    take: LECTURE_MAX,
  });
  if (fiches.length === 0) return [];
  const ids = fiches.map((f) => f.job.id);
  const [articles, faqs] = await Promise.all([
    db.article.findMany({
      where: { generatedByJobId: { in: ids } },
      select: { generatedByJobId: true },
    }),
    db.fAQ.findMany({
      where: { generatedByJobId: { in: ids } },
      select: { generatedByJobId: true },
    }),
  ]);
  const lies = new Set([...articles, ...faqs].map((l) => l.generatedByJobId));
  // Adresse inconnue (mise à jour d'un article en ligne, sortie illisible) : jamais candidate.
  const avecAdresse = fiches.flatMap((f) => {
    if (lies.has(f.job.id)) return [];
    const adresse = adresseFinale(f.job);
    return adresse ? [{ ...f, adresse }] : [];
  });
  if (avecAdresse.length === 0) return [];
  const adresses = [...new Set(avecAdresse.map((f) => f.adresse))];
  const [traductions, historique] = await Promise.all([
    db.articleTranslation.findMany({
      where: { slug: { in: adresses } },
      select: { slug: true },
    }),
    db.articleSlugHistory.findMany({
      where: { oldSlug: { in: adresses } },
      select: { oldSlug: true },
    }),
  ]);
  const prises = new Set([...traductions.map((t) => t.slug), ...historique.map((h) => h.oldSlug)]);
  return avecAdresse.filter((f) => !prises.has(f.adresse));
}

async function lister(db: BaseRetrait, deps: DepsRetrait) {
  const maintenant = deps.maintenant ?? new Date();
  const enVol = deps.enVol ?? publicationEnVol;
  const enBase = await lireCandidatesEnBase(db, maintenant);
  const occupees = await Promise.all(enBase.map((f) => enVol(f.id)));
  const libres = enBase.filter((_, i) => !occupees[i]);
  const retenues = libres.slice(0, PLAFOND_RETRAIT);
  const empreinte = createHash("sha256")
    .update(
      JSON.stringify(
        retenues.map(signature).sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
      ),
    )
    .digest("hex");
  return { retenues, libres, empreinte };
}

export async function listerCandidatsRetrait(
  db: BaseRetrait,
  deps: DepsRetrait = {},
): Promise<ListeRetrait> {
  const { retenues, libres, empreinte } = await lister(db, deps);
  return {
    lignes: retenues.map((f) => ({
      reviewId: f.id,
      jobId: f.job.id,
      titre: extractJobTitle(f.job.outputJsonRaw) ?? "Sans titre",
      type: f.job.contentType,
      date: f.job.createdAt,
    })),
    total: libres.length,
    jobIds: libres.map((f) => f.job.id),
    empreinte,
  };
}

export type ResultatRetrait =
  | { readonly ok: true; readonly nombre: number; readonly jobIds: ReadonlyArray<string> }
  | { readonly ok: false; readonly raison: "nombre" | "liste" };

class ListeChangee extends Error {}

export function noteDeRetrait(maintenant: Date, ancienne: string | null): string {
  const jour = maintenant.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" });
  return [`${PREFIXE_NOTE_RETRAIT}${jour}.`, ancienne].filter(Boolean).join("\n");
}

/** `demande` : le nombre retapé et l'empreinte de la liste affichée. */
export async function retirerJamaisPublies(
  db: BaseRetraitTransactionnelle,
  demande: { readonly nombre: number; readonly empreinte: string },
  deps: DepsRetrait = {},
): Promise<ResultatRetrait> {
  const maintenant = deps.maintenant ?? new Date();
  const vue = await lister(db, { ...deps, maintenant });
  if (vue.retenues.length === 0 || vue.empreinte !== demande.empreinte) {
    return { ok: false, raison: "liste" };
  }
  if (vue.retenues.length !== demande.nombre) return { ok: false, raison: "nombre" };
  try {
    await db.$transaction(
      async (tx) => {
        // Relecture dans la transaction : un article, une FAQ, une adresse ou une retouche apparus
        // depuis la liste annulent tout.
        const encore = new Map(
          (await lireCandidatesEnBase(tx, maintenant)).map((f) => [f.id, String(signature(f))]),
        );
        for (const f of vue.retenues) {
          if (encore.get(f.id) !== String(signature(f))) throw new ListeChangee();
          const fiche = await tx.reviewQueue.updateMany({
            where: { id: f.id, ...conditionFiche(maintenant) },
            data: { status: "rejected", reviewNotes: noteDeRetrait(maintenant, f.reviewNotes) },
          });
          if (fiche.count !== 1) throw new ListeChangee();
          const job = await tx.contentGenJob.updateMany({
            where: { id: f.job.id, ...conditionJob(maintenant) },
            data: {
              status: "cancelled",
              outputJsonRaw: sortieReduite(f.job),
              // Les dates de la tâche ne bougent pas.
              updatedAt: f.job.updatedAt,
            },
          });
          if (job.count !== 1) throw new ListeChangee();
        }
      },
      { isolationLevel: "Serializable", timeout: 60_000 },
    );
  } catch (e) {
    // P2034 : un autre geste écrivait les mêmes lignes (double clic, worker).
    if (e instanceof ListeChangee || (e as { code?: unknown }).code === "P2034") {
      return { ok: false, raison: "liste" };
    }
    throw e;
  }
  return { ok: true, nombre: vue.retenues.length, jobIds: vue.retenues.map((f) => f.job.id) };
}
