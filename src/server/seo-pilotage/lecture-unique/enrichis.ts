/**
 * Série des résultats enrichis lus à l'inspection (P-mesure-3). LECTURE SEULE.
 *
 * La rotation n'inspecte qu'une partie des pages chaque jour : une somme par jour ne se compare pas.
 * La valeur d'un jour D est le DERNIER ÉTAT CONNU de chaque chemin à la date D, avec le nombre de
 * chemins couverts. Table absente = série vide ; autre panne = `null` (jamais un faux zéro).
 *
 * L'agrégation se fait EN BASE : la requête rend, par jour et par type, ce qui CHANGE ce jour-là
 * (l'état d'un chemin est ajouté à sa visite, retiré à la suivante). La mémoire ne porte donc que
 * jours × types, jamais les lignes. Une amorce est lue avant le premier jour affiché : sans elle,
 * les pages pas encore revisitées manqueraient au début et la courbe monterait à tort.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";

import { decoderEntites } from "../coherence-plan/analyser";
import { ajouterJours, enJour } from "../ingestion/dates";
import { TYPE_AUCUN } from "../inspection/enrichis";
import { estTableAbsente } from "../interrupteur";

export const JOURS_LUS_ENRICHIS = 60;
/** Jours lus avant le premier jour affiché, pour connaître l'état des pages à cette date. */
export const JOURS_AMORCE_ENRICHIS = 31;

export interface TotalEnrichi {
  pages: number;
  elements: number;
  valides: number;
  erreurs: number;
  avertissements: number;
}

/** Variation d'un type un jour donné. Sous `TYPE_AUCUN`, `pages` compte les chemins NOUVEAUX. */
export interface DeltaEnrichi extends Readonly<TotalEnrichi> {
  readonly jour: string;
  readonly type: string;
}

export interface JourEnrichi {
  readonly jour: string;
  /** Pages dont l'état est connu à cette date (y compris sans aucun résultat enrichi). */
  readonly chemins: number;
  readonly types: Readonly<Record<string, TotalEnrichi>>;
}

export interface SerieEnrichis {
  readonly jours: ReadonlyArray<JourEnrichi>;
}

/** Cumule les variations ; ne rend que les jours à partir de `premierJour`. */
export function cumulerDeltas(
  deltas: ReadonlyArray<DeltaEnrichi>,
  premierJour: string,
): JourEnrichi[] {
  const parJour = new Map<string, DeltaEnrichi[]>();
  for (const d of deltas) {
    const jour = parJour.get(d.jour);
    if (jour) jour.push(d);
    else parJour.set(d.jour, [d]);
  }
  let chemins = 0;
  const totaux = new Map<string, TotalEnrichi>();
  const sortie: JourEnrichi[] = [];
  for (const jour of [...parJour.keys()].sort()) {
    for (const d of parJour.get(jour)!) {
      if (d.type === TYPE_AUCUN) {
        chemins += d.pages;
        continue;
      }
      // Google rend des libellés avec entités (« Fils d&#39;Ariane ») : décodés ICI, à la lecture. Les
      // variations s'additionnent, donc une clé encodée et sa forme lisible font un seul type.
      const type = decoderEntites(d.type);
      const t = totaux.get(type) ?? {
        pages: 0,
        elements: 0,
        valides: 0,
        erreurs: 0,
        avertissements: 0,
      };
      t.pages += d.pages;
      t.elements += d.elements;
      t.valides += d.valides;
      t.erreurs += d.erreurs;
      t.avertissements += d.avertissements;
      totaux.set(type, t);
    }
    if (jour < premierJour) continue;
    sortie.push({
      jour,
      chemins,
      types: Object.fromEntries(
        [...totaux].filter(([, t]) => t.pages > 0).map(([type, t]) => [type, { ...t }]),
      ),
    });
  }
  return sortie;
}

/** Table absente vue par une requête SQL directe : P2010 avec le code Postgres 42P01. */
function tableSqlAbsente(err: unknown): boolean {
  const e = err as { code?: unknown; meta?: { code?: unknown } } | null;
  return estTableAbsente(err) || (e?.code === "P2010" && e.meta?.code === "42P01");
}

export async function serieEnrichisParType(
  prisma: Partial<Pick<PrismaClient, "$queryRaw">>,
  maintenant: Date,
): Promise<SerieEnrichis | null> {
  if (!prisma.$queryRaw) return null;
  const premierJour = ajouterJours(enJour(maintenant), -JOURS_LUS_ENRICHIS);
  const amorce = ajouterJours(premierJour, -JOURS_AMORCE_ENRICHIS);
  try {
    const deltas = await prisma.$queryRaw<DeltaEnrichi[]>`
      WITH lignes AS (
        SELECT chemin, jour, type, elements, valides, erreurs, avertissements
        FROM gsc_inspection_enrichi
        WHERE jour >= ${amorce}::date
      ),
      visites AS (
        SELECT chemin, jour,
          LEAD(jour) OVER (PARTITION BY chemin ORDER BY jour) AS suivante,
          ROW_NUMBER() OVER (PARTITION BY chemin ORDER BY jour) AS rang
        FROM (SELECT DISTINCT chemin, jour FROM lignes) AS d
      ),
      variations AS (
        SELECT jour, type, 1 AS pages, elements, valides, erreurs, avertissements
        FROM lignes WHERE type <> ${TYPE_AUCUN} AND elements > 0
        UNION ALL
        SELECT v.suivante, l.type, -1, -l.elements, -l.valides, -l.erreurs, -l.avertissements
        FROM lignes l JOIN visites v ON v.chemin = l.chemin AND v.jour = l.jour
        WHERE v.suivante IS NOT NULL AND l.type <> ${TYPE_AUCUN} AND l.elements > 0
        UNION ALL
        SELECT jour, ${TYPE_AUCUN}, CASE WHEN rang = 1 THEN 1 ELSE 0 END, 0, 0, 0, 0
        FROM visites
      )
      SELECT to_char(jour, 'YYYY-MM-DD') AS jour, type,
        SUM(pages)::int AS pages, SUM(elements)::int AS elements, SUM(valides)::int AS valides,
        SUM(erreurs)::int AS erreurs, SUM(avertissements)::int AS avertissements
      FROM variations
      GROUP BY variations.jour, type
      ORDER BY variations.jour, type`;
    return { jours: cumulerDeltas(deltas, premierJour) };
  } catch (err) {
    if (tableSqlAbsente(err)) return { jours: [] };
    console.warn(
      `[inspection] résultats enrichis illisibles : ${err instanceof Error ? err.name : "erreur"}`,
    );
    return null;
  }
}
