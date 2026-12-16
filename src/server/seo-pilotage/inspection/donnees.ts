/**
 * Accès aux données de la rotation d'inspection (P5) : candidats (routes publiques + impressions
 * des tables de P2), dernière ligne d'un chemin, écriture d'une ligne, mémoire du dernier passage.
 * Lecture seule sauf `ecrireLigne` (table `gsc_inspections`) et la mémoire Redis du dernier passage.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { normaliserChemin } from "../donnees/chemins";
import { normaliserAdresse } from "../inventaire/adresse";
import { recopierDansInventaire } from "./recopie-inventaire";
import { lireClicsGoogleParChemin } from "../lecture-unique/clics-google";
import type { CandidatInspection } from "./priorites";
import {
  URL_SITE,
  type DepsRotation,
  type LigneInspection,
  type ResultatsEnrichis,
} from "./rotation";

export const CLE_DERNIER_PASSAGE = "gsc:inspection:derniere";
const JOUR_MS = 86_400_000;

type PrismaInspection = Pick<PrismaClient, "siteRoute" | "gscPageJour" | "gscInspection">;

export interface RedisPassages {
  hgetall(cle: string): Promise<Record<string, string>>;
  hset(cle: string, champ: string, valeur: string): Promise<unknown>;
}

/** Taille maximale (octets) du JSON des résultats enrichis enregistré. */
export const TAILLE_MAX_ENRICHIS = 8 * 1024;
const MESSAGE_MAX = 200;

interface EntreeEnrichie {
  readonly richResultType?: string;
  readonly items?: ReadonlyArray<{
    readonly issues?: ReadonlyArray<{ readonly issueMessage?: string; readonly severity?: string }>;
  }>;
}

const octets = (r: ResultatsEnrichis): number => Buffer.byteLength(JSON.stringify(r));

/**
 * Résumé BORNÉ (8 Ko) du `richResultsResult` de Google. Si le résumé dépasse, on retire des
 * messages par la fin (listes toujours des JSON valides) et on pose `tronque: true`.
 * Aucune URL ni donnée de requête : seulement des types et des messages de Google.
 */
export function resumerResultatsEnrichis(
  brut:
    | { readonly verdict?: string; readonly detectedItems?: ReadonlyArray<EntreeEnrichie> }
    | null
    | undefined,
): ResultatsEnrichis | null {
  if (!brut) return null;
  const types: string[] = [];
  const erreurs: string[] = [];
  const avertissements: string[] = [];
  for (const e of brut.detectedItems ?? []) {
    const type = (e.richResultType ?? "inconnu").slice(0, 80);
    if (!types.includes(type)) types.push(type);
    for (const it of e.items ?? []) {
      for (const p of it.issues ?? []) {
        const ligne = `${type} : ${(p.issueMessage ?? "").slice(0, MESSAGE_MAX)}`;
        const gravite = (p.severity ?? "").toUpperCase();
        if (gravite === "ERROR") erreurs.push(ligne);
        else if (gravite === "WARNING") avertissements.push(ligne);
      }
    }
  }
  const r: { -readonly [K in keyof ResultatsEnrichis]: ResultatsEnrichis[K] } = {
    verdict: brut.verdict?.slice(0, 40) ?? null,
    types: types.slice(0, 50),
    erreurs,
    avertissements,
  };
  if (octets(r) <= TAILLE_MAX_ENRICHIS) return r;
  r.tronque = true;
  const e = [...erreurs];
  const a = [...avertissements];
  const t = [...r.types];
  r.erreurs = e;
  r.avertissements = a;
  r.types = t;
  while (octets(r) > TAILLE_MAX_ENRICHIS && (e.length > 0 || a.length > 0 || t.length > 0)) {
    // Les avertissements partent avant les erreurs, puis les types (borne garantie en octets).
    if (a.length > 0) a.pop();
    else if (e.length > 0) e.pop();
    else t.pop();
  }
  return r;
}

function maxDate(a: Date | null, b: Date | null): Date | null {
  if (!a) return b;
  if (!b) return a;
  return a.getTime() >= b.getTime() ? a : b;
}

const jourUtc = (d: Date): Date =>
  new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));

export async function chargerCandidats(
  prisma: PrismaInspection,
  redis: RedisPassages,
  maintenant: Date,
): Promise<CandidatInspection[]> {
  const aujourdhui = jourUtc(maintenant);
  const debut14 = new Date(aujourdhui.getTime() - 14 * JOUR_MS);
  const debut28 = new Date(aujourdhui.getTime() - 28 * JOUR_MS);

  const [routes, recentes, precedentes, lignes, vus] = await Promise.all([
    prisma.siteRoute.findMany({
      where: {
        visibility: "public",
        status: "live",
        removedAt: null,
        pathRendered: { not: null },
        NOT: { pathRendered: { contains: "[" } },
      },
      // Ordre fixe : le dédoublonnage FR/EN garde toujours la même ligne.
      orderBy: { pathRendered: "asc" },
      select: {
        pathRendered: true,
        lastModifiedAt: true,
        createdAt: true,
        isIndexable: true,
      },
    }),
    // Tous types de recherche confondus, comme avant (`typeRecherche: null`) : l'écart avec « web »
    // est une décision de produit, pas un effet de bord de la redirection vers la source unique.
    lireClicsGoogleParChemin(prisma, { debut: debut14, typeRecherche: null }),
    lireClicsGoogleParChemin(prisma, { debut: debut28, finExclue: debut14, typeRecherche: null }),
    prisma.gscInspection.groupBy({ by: ["chemin"], _max: { inspecteLe: true } }),
    redis.hgetall(CLE_DERNIER_PASSAGE),
  ]);

  const somme = (l: ReadonlyArray<{ chemin: string; impressions: number }>) =>
    new Map(l.map((x) => [x.chemin, x.impressions]));
  const imp14 = somme(recentes);
  const impPrec = somme(precedentes);
  const derniere = new Map<string, number>();
  for (const l of lignes) {
    if (l._max.inspecteLe) derniere.set(l.chemin, l._max.inspecteLe.getTime());
  }
  for (const [chemin, ms] of Object.entries(vus)) {
    const t = Number(ms);
    if (Number.isFinite(t) && t > (derniere.get(chemin) ?? 0)) derniere.set(chemin, t);
  }

  const vues = new Set<string>();
  const sortie: CandidatInspection[] = [];
  for (const r of routes) {
    const chemin = r.pathRendered ? normaliserChemin(r.pathRendered) : null;
    if (!chemin || vues.has(chemin)) continue;
    vues.add(chemin);
    const dernier = derniere.get(chemin);
    sortie.push({
      chemin,
      ...(r.pathRendered ? { cheminRendu: r.pathRendered } : {}),
      // `lastModifiedAt` n'est écrit par aucun code aujourd'hui : la création de la route (page
      // nouvelle) tient lieu de date de publication. Une page seulement modifiée est couverte par
      // le suivi après publication (articles) ; limite connue.
      modifieLe: maxDate(r.lastModifiedAt, r.createdAt),
      derniereInspection: dernier === undefined ? null : new Date(dernier),
      impressions14: imp14.get(chemin) ?? 0,
      impressionsPrecedentes14: impPrec.get(chemin) ?? 0,
      noindex: r.isIndexable === false,
    });
  }
  return sortie;
}

/** Dernière ligne d'inspection d'un chemin (colonnes comparées par la règle « une ligne si un champ change »). */
export async function derniereLigneInspection(
  prisma: Pick<PrismaClient, "gscInspection">,
  chemin: string,
): Promise<Omit<LigneInspection, "chemin"> | null> {
  const l = await prisma.gscInspection.findFirst({
    where: { chemin },
    orderBy: { inspecteLe: "desc" },
    select: {
      verdict: true,
      couverture: true,
      canoniqueGoogle: true,
      canoniqueDeclaree: true,
      dernierPassageRobot: true,
      robotsTxtState: true,
      pageFetchState: true,
      indexingState: true,
      richResultsResult: true,
    },
  });
  if (!l) return null;
  const { richResultsResult, ...reste } = l;
  // Une ancienne ligne porte NULL partout : lisible, sans erreur.
  return {
    ...reste,
    resultatsEnrichis: (richResultsResult as ResultatsEnrichis | null) ?? null,
  };
}

/** Données Prisma d'une ligne d'inspection (JSON : NULL SQL quand il n'y a rien). */
export function donneesLigneInspection(l: LigneInspection) {
  const { resultatsEnrichis, ...champs } = l;
  return {
    ...champs,
    ...(resultatsEnrichis ? { richResultsResult: { ...resultatsEnrichis } } : {}),
  };
}

export function accesLignes(
  prisma: Pick<PrismaClient, "gscInspection"> & Partial<Pick<PrismaClient, "seoUrlConnue">>,
  redis: Pick<RedisPassages, "hset">,
): Pick<DepsRotation, "derniereLigne" | "ecrireLigne" | "marquerVue"> {
  return {
    derniereLigne: (chemin) => derniereLigneInspection(prisma, chemin),
    ecrireLigne: async (l: LigneInspection) => {
      await prisma.gscInspection.create({ data: donneesLigneInspection(l) });
      // K4 : le motif est aussi recopié dans l'inventaire (best-effort : table absente ⇒ ignoré).
      // ⚠️ Pour une page suivie, la recopie n'a lieu que quand une ligne est ÉCRITE (un champ a changé) :
      // `SeoUrlConnue.inspecteLe` n'avance pas quand rien ne change. K6 ne doit PAS le lire comme « dernière
      // inspection » des pages suivies (c'est `GscInspection` qui le dit).
      const norm = normaliserAdresse(`${URL_SITE}${l.chemin}`);
      if (norm) {
        await recopierDansInventaire(
          prisma,
          norm.adresse,
          {
            couverture: l.couverture,
            verdict: l.verdict,
            pageFetchState: l.pageFetchState,
          },
          new Date(),
        );
      }
    },
    marquerVue: async (chemin, quand) => {
      await redis.hset(CLE_DERNIER_PASSAGE, chemin, String(quand.getTime()));
    },
  };
}
