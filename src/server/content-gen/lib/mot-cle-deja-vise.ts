/**
 * Mots-clés déjà visés par un contenu : la rotation ne doit jamais en resservir un.
 *
 * Sources (lectures bornées, cache mémoire de 60 s, colonnes précises, jamais de contenu entier) :
 *  - `content_intentions` (état ≠ « libre ») : clé déjà normalisée ;
 *  - jobs en cours, en relecture ou publiés : `outputJsonRaw.contexteGeneration.resolvedKeyword`.
 *    (Ici le contexte est lu pour TOUS les types, car il ne sert qu'à exclure un mot-clé de la
 *    rotation ; `motCleDuJob`, qui juge à la publication, ne le lit que pour 3 types.)
 *    Ce contexte N'EST PAS conservé partout : la sortie finale ne l'a plus, et le branchement de la
 *    chaîne réécrit `outputJsonRaw` en `{ chaine }` (annulé, à relire). Pour ces jobs, on complète
 *    avec `inputPayload.primaryKeyword`, puis `outputJsonRaw.primaryKeyword` (seulement pour les
 *    types où c'est un vrai mot-clé, pas un titre ni une question), puis avec le titre (un titre
 *    vise le mot-clé si tous les mots du mot-clé y figurent).
 *
 * Comparaison par `normaliserRequete` (ordre, mots vides, pluriel ignorés).
 */
import { Prisma } from "../../../../prisma/generated/client";
import { prisma } from "@/lib/prisma";
import { normaliserRequete } from "../strategie/carte-requetes";
import { CLE_RETIRE } from "../publication/retrait-marque";
import { prefixeReservation } from "../porte-qualite/contexte-reel";
import { relectureExigeeParOrigine } from "../quality/relecture-obligatoire";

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
/** Durée de vie des données lues (plusieurs jobs se suivent dans le même processus). */
const DUREE_CACHE_MS = 60_000;
/** Nombre minimal de mots significatifs pour qu'un titre écarte un mot-clé. */
const MOTS_MIN_VOIE_TITRE = 3;

export interface MotsClesDejaVises {
  /** Requêtes normalisées déjà visées (mot-clé exact). */
  readonly requetes: ReadonlySet<string>;
  /** Titres de jobs sans mot-clé retrouvé : forme normalisée et ensemble de mots. */
  readonly titres: ReadonlyArray<TitreVise>;
  /** Faux si une lecture a échoué : le filtre est alors partiel (comportement historique). */
  readonly complet: boolean;
}

export interface TitreVise {
  readonly normalise: string;
  readonly mots: ReadonlySet<string>;
}

export const AUCUN_MOT_CLE_VISE: MotsClesDejaVises = {
  requetes: new Set(),
  titres: [],
  complet: false,
};

interface LigneJob {
  readonly id: string;
  readonly mot: string | null;
  readonly titre: string | null;
  readonly status: string;
  readonly createdAt: Date;
}

/** Statuts d'un job pas encore abouti : un job de ce type créé plus tard cède la place. */
const STATUTS_EN_FILE: ReadonlySet<string> = new Set([
  "queued",
  "running",
  "generating_text",
  "generating_image",
  "running_qa",
  "quality_improving",
]);

interface JobLu {
  readonly id: string;
  readonly requete: string | null;
  readonly titre: TitreVise | null;
  readonly status: string;
  readonly createdAt: Date;
}

interface InstantaneLu {
  /** Requête normalisée → source de la réservation (`porte:<jobId>` quand elle appartient à un job). */
  readonly intentions: ReadonlyMap<string, string | null>;
  readonly jobs: ReadonlyArray<JobLu>;
  readonly expire: number;
}

let cache: InstantaneLu | null = null;
/** Mots-clés attribués par ce processus, pas encore visibles en base. */
let attribues: Array<{ requete: string; jobId: string | null; expire: number }> = [];

/** Remet le cache à zéro : tests uniquement. */
export function __reinitialiserCacheMotsClesVises(): void {
  cache = null;
  attribues = [];
}

/** Ajoute au cache le mot-clé que ce processus vient d'attribuer à un job. */
export function noterMotCleAttribue(terme: string, jobId?: string): void {
  const requete = normaliserRequete(terme);
  if (!requete) return;
  attribues.push({ requete, jobId: jobId ?? null, expire: Date.now() + DUREE_CACHE_MS });
}

async function lire(): Promise<InstantaneLu> {
  const intentions = new Map<string, string | null>();
  const lignes = await prisma.contentIntention.findMany({
    where: { etat: { not: "libre" } },
    select: { requeteNormalisee: true, source: true },
    orderBy: { requeteNormalisee: "asc" },
    take: LIMITE_INTENTIONS,
  });
  for (const i of lignes) {
    if (!i.requeteNormalisee) continue;
    intentions.set(i.requeteNormalisee, i.source ?? null);
  }
  // `status` est comparé à un tableau typé de l'énumération : pas de cast de la colonne,
  // donc l'index sur status reste utilisable.
  const jobsLus = await prisma.$queryRaw<readonly LigneJob[]>(Prisma.sql`
    SELECT id,
           COALESCE("outputJsonRaw"->'contexteGeneration'->>'resolvedKeyword',
                    "inputPayload"->>'primaryKeyword',
                    CASE WHEN "contentType"::text IN ('blog_article', 'blog_from_keywords', 'guide_pilier')
                              OR "outputJsonRaw"->>${CLE_RETIRE} = 'true'
                         THEN "outputJsonRaw"->>'primaryKeyword' END) AS mot,
           "inputPayload"->>'title' AS titre,
           status AS status,
           "createdAt" AS "createdAt"
    FROM content_gen_jobs
    WHERE status = ANY(${[...STATUTS_VISANT_UN_MOT_CLE]}::"ContentGenJobStatus"[])
       OR (status = 'cancelled' AND "outputJsonRaw"->>${CLE_RETIRE} = 'true')
    ORDER BY "createdAt" DESC
    LIMIT ${LIMITE_JOBS}
  `);
  const jobs = jobsLus.map((j) => {
    const mot = j.mot ? normaliserRequete(j.mot) : "";
    const meta = { status: j.status, createdAt: new Date(j.createdAt) };
    if (mot) return { id: j.id, requete: mot, titre: null, ...meta };
    const t = j.titre ? normaliserRequete(j.titre) : "";
    return {
      id: j.id,
      requete: null,
      titre: t ? { normalise: t, mots: new Set(t.split(" ")) } : null,
      ...meta,
    };
  });
  return { intentions, jobs, expire: Date.now() + DUREE_CACHE_MS };
}

/**
 * `jobIdExclu` : le job qui cherche son mot-clé ne se compte pas lui-même (une relance du même
 * job doit pouvoir retrouver son mot-clé). L'exclusion est appliquée après le cache.
 *
 * `creeLe` : date de création du job qui cherche. Un job encore en file ou en cours (queued,
 * running, generating_*, running_qa, quality_improving) créé APRÈS elle (à égalité, `id` plus
 * grand) n'est pas compté : de deux jobs au même mot-clé, seul le plus récent s'arrête, jamais
 * les deux. Les jobs en relecture ou publiés comptent toujours. Sans `creeLe` : inchangé.
 */
export async function chargerMotsClesDejaVises(
  jobIdExclu?: string,
  creeLe?: Date,
): Promise<MotsClesDejaVises> {
  if (process.env.DATABASE_URL?.includes("stub.invalid")) return AUCUN_MOT_CLE_VISE;
  let complet = true;
  if (!cache || cache.expire <= Date.now()) {
    try {
      cache = await lire();
    } catch (err) {
      // Un échec n'est jamais mis en cache : la lecture est retentée au prochain appel.
      cache = null;
      complet = false;
      console.warn(
        JSON.stringify({
          event: "mot_cle_deja_vise_lecture_echec",
          message:
            "AVERTISSEMENT : lecture des mots-clés déjà visés impossible : filtre partiel, rotation inchangée (risque de doublon de mot-clé)",
          erreur: err instanceof Error ? err.message : String(err),
          timestamp: new Date().toISOString(),
        }),
      );
    }
  }
  const maintenant = Date.now();
  attribues = attribues.filter((a) => a.expire > maintenant);
  const requetes = new Set<string>();
  // Une intention réservée par le job courant (`porte:<jobId>`) n'est pas « un autre contenu ».
  const sourceCourante = jobIdExclu ? prefixeReservation(jobIdExclu) : null;
  for (const [requete, source] of cache?.intentions ?? []) {
    if (sourceCourante && source === sourceCourante) continue;
    requetes.add(requete);
  }
  const titres: TitreVise[] = [];
  for (const j of cache?.jobs ?? []) {
    if (jobIdExclu && j.id === jobIdExclu) continue;
    if (creeLe && STATUTS_EN_FILE.has(j.status)) {
      const t = j.createdAt.getTime();
      const c = creeLe.getTime();
      if (t > c || (t === c && jobIdExclu !== undefined && j.id > jobIdExclu)) continue;
    }
    if (j.requete) requetes.add(j.requete);
    else if (j.titre) titres.push(j.titre);
  }
  for (const a of attribues) {
    if (jobIdExclu && a.jobId === jobIdExclu) continue;
    requetes.add(a.requete);
  }
  if (complet && requetes.size === 0 && titres.length === 0) {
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

/**
 * Vrai si une page vise déjà cette requête : mot-clé identique après normalisation, ou titre
 * qui l'est aussi, ou titre contenant TOUS les mots d'un mot-clé d'au moins 3 mots significatifs.
 * Un titre court (« audit IA » dans « Audit IA pour les cabinets ») n'écarte rien.
 */
export function motCleDejaVise(terme: string, vises: MotsClesDejaVises): boolean {
  const n = normaliserRequete(terme);
  if (!n) return false;
  if (vises.requetes.has(n)) return true;
  const mots = n.split(" ");
  return vises.titres.some(
    (t) =>
      t.normalise === n || (mots.length >= MOTS_MIN_VOIE_TITRE && mots.every((m) => t.mots.has(m))),
  );
}

const TYPES_ARRET_MOT_CLE_SAISI = new Set(["blog_article", "blog_from_keywords", "guide_pilier"]);

/**
 * Faut-il arrêter ce job avant l'appel IA parce que son mot-clé SAISI À LA MAIN est déjà visé ?
 * Comparaison exacte après normalisation (jamais avec les titres : trop de faux refus).
 * Ne s'applique PAS : hors des trois types ci-dessus, aux régénérations (`refreshArticleId`),
 * au plan éditorial (`plan365`, qui porte sa propre intention), aux reprises de brouillon et aux
 * régénérations qualité du même job, ni aux mots-clés attribués par la rotation (absents du
 * `inputPayload`). Lecture partielle (`complet` faux) : on laisse passer.
 */
export function motCleSaisiDejaVise(entree: {
  readonly contentType: string;
  readonly inputPayload: Record<string, unknown>;
  readonly reprise: boolean;
  readonly vises: MotsClesDejaVises;
}): string | null {
  const { contentType, inputPayload, reprise, vises } = entree;
  if (reprise || !vises.complet) return null;
  if (!TYPES_ARRET_MOT_CLE_SAISI.has(contentType)) return null;
  if (typeof inputPayload["refreshArticleId"] === "string") return null;
  if (relectureExigeeParOrigine(inputPayload)) return null;
  const saisi = inputPayload["primaryKeyword"];
  if (typeof saisi !== "string") return null;
  const n = normaliserRequete(saisi);
  if (!n) return null;
  return vises.requetes.has(n) ? saisi.trim() : null;
}
