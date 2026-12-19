/**
 * Mots-clés déjà visés par un contenu : la rotation ne doit jamais en resservir un.
 *
 * Sources (lectures bornées, colonnes précises, jamais de contenu entier) :
 *  - `content_intentions` (état ≠ « libre ») : clé déjà normalisée ;
 *  - jobs en cours, en relecture ou publiés : `outputJsonRaw.contexteGeneration.resolvedKeyword`.
 *    Ce contexte N'EST PAS conservé partout : le branchement de la chaîne réécrit
 *    `outputJsonRaw` en `{ chaine }` (annulé, à relire). Pour ces jobs, on complète avec
 *    `inputPayload.primaryKeyword` puis avec le titre (un titre vise le mot-clé si tous
 *    les mots du mot-clé y figurent).
 *
 * Comparaison par `normaliserRequete` (ordre, mots vides, pluriel ignorés).
 */
import { Prisma } from "../../../../prisma/generated/client";
import { prisma } from "@/lib/prisma";
import { normaliserRequete } from "../strategie/carte-requetes";

const STATUTS_VISANT_UN_MOT_CLE = [
  "queued",
  "running",
  "generating_text",
  "generating_image",
  "running_qa",
  "quality_improving",
  "needs_review",
  "approved",
  "publishing",
  "published",
] as const;

/** Bornes de lecture : le worker a déjà manqué de mémoire. */
const LIMITE_INTENTIONS = 20_000;
const LIMITE_JOBS = 5_000;

export interface MotsClesDejaVises {
  /** Requêtes normalisées déjà visées (mot-clé exact). */
  readonly requetes: ReadonlySet<string>;
  /** Titres de jobs sans mot-clé retrouvé, en ensembles de mots normalisés. */
  readonly titres: ReadonlyArray<ReadonlySet<string>>;
  /** Faux si une lecture a échoué : le filtre est alors partiel (comportement historique). */
  readonly complet: boolean;
}

export const AUCUN_MOT_CLE_VISE: MotsClesDejaVises = {
  requetes: new Set(),
  titres: [],
  complet: false,
};

interface LigneJob {
  readonly mot: string | null;
  readonly titre: string | null;
}

export async function chargerMotsClesDejaVises(): Promise<MotsClesDejaVises> {
  if (process.env.DATABASE_URL?.includes("stub.invalid")) return AUCUN_MOT_CLE_VISE;
  const requetes = new Set<string>();
  const titres: Set<string>[] = [];
  let complet = true;
  try {
    const intentions = await prisma.contentIntention.findMany({
      where: { etat: { not: "libre" } },
      select: { requeteNormalisee: true },
      take: LIMITE_INTENTIONS,
    });
    for (const i of intentions) if (i.requeteNormalisee) requetes.add(i.requeteNormalisee);
    const jobs = await prisma.$queryRaw<readonly LigneJob[]>(Prisma.sql`
      SELECT COALESCE("outputJsonRaw"->'contexteGeneration'->>'resolvedKeyword',
                      "inputPayload"->>'primaryKeyword') AS mot,
             "inputPayload"->>'title' AS titre
      FROM content_gen_jobs
      WHERE status::text = ANY(${[...STATUTS_VISANT_UN_MOT_CLE]}::text[])
      ORDER BY "createdAt" DESC
      LIMIT ${LIMITE_JOBS}
    `);
    for (const j of jobs) {
      if (j.mot) {
        const n = normaliserRequete(j.mot);
        if (n) requetes.add(n);
      } else if (j.titre) {
        const n = normaliserRequete(j.titre);
        if (n) titres.push(new Set(n.split(" ")));
      }
    }
  } catch (err) {
    complet = false;
    console.warn(
      JSON.stringify({
        event: "mot_cle_deja_vise_lecture_echec",
        message: "Lecture des mots-clés déjà visés impossible : filtre partiel, rotation inchangée",
        erreur: err instanceof Error ? err.message : String(err),
        timestamp: new Date().toISOString(),
      }),
    );
  }
  if (requetes.size === 0 && titres.length === 0) {
    console.warn(
      JSON.stringify({
        event: "mot_cle_deja_vise_base_muette",
        message: "Aucun mot-clé déjà visé lu : comportement historique conservé",
        timestamp: new Date().toISOString(),
      }),
    );
  }
  return { requetes, titres, complet };
}

/** Vrai si une page vise déjà cette requête (mot-clé identique après normalisation, ou titre qui le contient). */
export function motCleDejaVise(terme: string, vises: MotsClesDejaVises): boolean {
  const n = normaliserRequete(terme);
  if (!n) return false;
  if (vises.requetes.has(n)) return true;
  const mots = n.split(" ");
  // Un mot unique (« audit ») figure dans trop de titres : le titre ne vaut qu'à partir de 2 mots.
  if (mots.length < 2) return false;
  return vises.titres.some((t) => mots.every((m) => t.has(m)));
}
