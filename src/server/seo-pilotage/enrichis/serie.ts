/**
 * Série quotidienne « résultats enrichis par type » (N13) : ESTIMATION à partir de la dernière
 * inspection d'URL de chaque adresse (`GscInspection.richResultsResult`). Ce n'est PAS le chiffre
 * exact du rapport de Google (celui-ci vient de l'import CSV, N12) : l'écran la marque « échantillon ».
 *
 * Stockage : une ligne `ContentGenConfig` `gsc:enrichis:serie` (aucune migration), 120 points au plus,
 * 8 Ko au plus (les plus anciens points partent d'abord).
 *
 * Règle d'or : « inconnu » n'est JAMAIS un zéro. Une adresse sans résultat enrichi lisible compte dans
 * `inconnues` et dans aucun type ; un type sans aucune adresse lisible vaut `null`.
 *
 * Point = `[jour, inspectees, inconnues, fil, offre]` ; chaque type = `[presentes, enErreur,
 * avecAvertissement, absentesAttendues, presentesInattendues]` (nombres d'ADRESSES), ou `null`.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { buildStub, estTableAbsente, pilotageSeoActif } from "../interrupteur";
import {
  attendusPourChemin,
  typeSuiviDepuisLibelle,
  TYPES_SUIVIS,
  type TypeSuivi,
} from "./attendus";

export const CLE_SERIE_ENRICHIS = "gsc:enrichis:serie";
export const POINTS_MAX = 120;
export const OCTETS_MAX = 8 * 1024;
const LOT = 500;
const LOTS_MAX = 100;

export type CompteursType = readonly [number, number, number, number, number];
export type PointSerie = readonly [
  jour: string,
  inspectees: number,
  inconnues: number,
  fil: CompteursType | null,
  offre: CompteursType | null,
];

export interface SerieEnrichis {
  readonly version: 1;
  readonly majLe: string;
  /** Toujours vrai : estimation sur les adresses inspectées, jamais le chiffre exact de Google. */
  readonly echantillon: true;
  readonly points: readonly PointSerie[];
}

export interface LigneEnrichie {
  readonly chemin: string;
  readonly richResultsResult: unknown;
}

interface Resume {
  readonly types: readonly string[];
  readonly erreurs: readonly string[];
  readonly avertissements: readonly string[];
}

/** `null` = illisible ou absent (inconnu). `types: []` lu = Google n'a détecté aucun type. */
function lireResume(v: unknown): Resume | null {
  if (typeof v !== "object" || v === null || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  const liste = (x: unknown): string[] | null =>
    Array.isArray(x) && x.every((e) => typeof e === "string") ? (x as string[]) : null;
  const types = liste(o["types"]);
  if (types === null) return null;
  return {
    types,
    erreurs: liste(o["erreurs"]) ?? [],
    avertissements: liste(o["avertissements"]) ?? [],
  };
}

const typeDuMessage = (m: string): TypeSuivi | null =>
  typeSuiviDepuisLibelle(m.split(" : ")[0] ?? "");

/**
 * Agrège UN jour : `lignes` = la dernière inspection de chaque adresse (une ligne par chemin),
 * `etatAttendu` = état attendu de l'inventaire par chemin.
 */
export function agregerJour(
  jour: string,
  lignes: readonly LigneEnrichie[],
  etatAttendu: ReadonlyMap<string, string>,
  ouvertes?: ReadonlySet<string>,
): PointSerie {
  let lisibles = 0;
  let inconnues = 0;
  const c: Record<TypeSuivi, number[]> = { fil: [0, 0, 0, 0, 0], offre: [0, 0, 0, 0, 0] };
  for (const l of lignes) {
    const r = lireResume(l.richResultsResult);
    if (r === null) {
      inconnues += 1;
      continue;
    }
    lisibles += 1;
    const presents = new Set<TypeSuivi>();
    for (const t of r.types) {
      const k = typeSuiviDepuisLibelle(t);
      if (k) presents.add(k);
    }
    const enErreur = new Set(
      r.erreurs.map(typeDuMessage).filter((k): k is TypeSuivi => k !== null),
    );
    const avert = new Set(
      r.avertissements.map(typeDuMessage).filter((k): k is TypeSuivi => k !== null),
    );
    const attendus = attendusPourChemin(l.chemin, etatAttendu.get(l.chemin), ouvertes);
    for (const k of TYPES_SUIVIS) {
      const a = c[k];
      if (presents.has(k)) a[0] = (a[0] ?? 0) + 1;
      if (enErreur.has(k)) a[1] = (a[1] ?? 0) + 1;
      if (avert.has(k)) a[2] = (a[2] ?? 0) + 1;
      if (attendus?.[k] === true && !presents.has(k)) a[3] = (a[3] ?? 0) + 1;
      if (attendus?.[k] === false && presents.has(k)) a[4] = (a[4] ?? 0) + 1;
    }
  }
  const type = (k: TypeSuivi): CompteursType | null =>
    lisibles === 0 ? null : (c[k] as unknown as CompteursType);
  return [jour, lisibles, inconnues, type("fil"), type("offre")];
}

/** Ajoute (ou remplace, même jour) un point, trie, borne à 120 points et 8 Ko. */
export function ajouterPoint(
  serie: SerieEnrichis | null,
  point: PointSerie,
  maintenant: Date,
): SerieEnrichis {
  const gardes = (serie?.points ?? []).filter((p) => p[0] !== point[0]);
  let points = [...gardes, point].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  points = points.slice(-POINTS_MAX);
  const fabriquer = (p: readonly PointSerie[]): SerieEnrichis => ({
    version: 1,
    majLe: maintenant.toISOString(),
    echantillon: true,
    points: p,
  });
  while (points.length > 1 && Buffer.byteLength(JSON.stringify(fabriquer(points))) > OCTETS_MAX) {
    points = points.slice(1);
  }
  return fabriquer(points);
}

export function lireSerie(valeur: unknown): SerieEnrichis | null {
  if (typeof valeur !== "object" || valeur === null) return null;
  const o = valeur as Record<string, unknown>;
  if (o["version"] !== 1 || !Array.isArray(o["points"])) return null;
  return o as unknown as SerieEnrichis;
}

export function serieEnrichisActive(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["SEO_ENRICHIS_SERIE_ENABLED"] === "true" && pilotageSeoActif(env);
}

export interface DepsSerie {
  readonly prisma: Pick<PrismaClient, "contentGenConfig" | "seoUrlConnue"> &
    Partial<Pick<PrismaClient, "$queryRaw">>;
  /** Dernière inspection de chaque adresse, par lots triés par chemin (remplaçable en test). */
  readonly lireLot?: (apres: string | null, limite: number) => Promise<readonly LigneEnrichie[]>;
  readonly maintenant?: () => Date;
  readonly env?: Readonly<Record<string, string | undefined>>;
}

export type IssueSerie =
  | { readonly issue: "saute"; readonly motif: string }
  | { readonly issue: "fait"; readonly inspectees: number; readonly inconnues: number };

export async function tacheSerieEnrichis(deps: DepsSerie): Promise<IssueSerie> {
  const env = deps.env ?? process.env;
  if (!serieEnrichisActive(env)) return { issue: "saute", motif: "eteint" };
  if (buildStub(env)) return { issue: "saute", motif: "build_stub" };
  const maintenant = (deps.maintenant ?? (() => new Date()))();
  const queryRaw = deps.prisma.$queryRaw;
  const lireLot =
    deps.lireLot ??
    (async (apres: string | null, limite: number): Promise<LigneEnrichie[]> => {
      if (!queryRaw) return [];
      const rows = await deps.prisma.$queryRaw!<
        { chemin: string; rich_results_result: unknown }[]
      >`SELECT DISTINCT ON (chemin) chemin, rich_results_result
        FROM gsc_inspections
        WHERE propriete = '' AND (${apres}::text IS NULL OR chemin > ${apres}::text)
        ORDER BY chemin, inspecte_le DESC
        LIMIT ${limite}`;
      return rows.map((r) => ({ chemin: r.chemin, richResultsResult: r.rich_results_result }));
    });
  try {
    // État attendu par chemin : « indexable » l'emporte (les variantes http/www partagent le chemin).
    const etat = new Map<string, string>();
    try {
      for (const u of await deps.prisma.seoUrlConnue.findMany({
        select: { chemin: true, etatAttendu: true },
      })) {
        if (etat.get(u.chemin) !== "indexable") etat.set(u.chemin, u.etatAttendu);
      }
    } catch (e) {
      // Inventaire absent : aucun attendu (jamais un faux « absent »), la série reste écrite.
      if (!estTableAbsente(e)) throw e;
    }
    const lignes: LigneEnrichie[] = [];
    let apres: string | null = null;
    for (let i = 0; i < LOTS_MAX; i += 1) {
      const lot = await lireLot(apres, LOT);
      lignes.push(...lot);
      if (lot.length < LOT) break;
      apres = lot[lot.length - 1]!.chemin;
    }
    const jour = maintenant.toISOString().slice(0, 10);
    const point = agregerJour(jour, lignes, etat);
    const ligne = await deps.prisma.contentGenConfig.findUnique({
      where: { key: CLE_SERIE_ENRICHIS },
    });
    const serie = ajouterPoint(lireSerie(ligne?.value), point, maintenant);
    const json = JSON.parse(JSON.stringify(serie)) as object;
    await deps.prisma.contentGenConfig.upsert({
      where: { key: CLE_SERIE_ENRICHIS },
      update: { value: json },
      create: {
        key: CLE_SERIE_ENRICHIS,
        value: json,
        description:
          "Série quotidienne des résultats enrichis par type (estimation sur les inspections d'URL, N13)",
      },
    });
    return { issue: "fait", inspectees: point[1], inconnues: point[2] };
  } catch (e) {
    if (estTableAbsente(e)) return { issue: "saute", motif: "table_absente" };
    throw e;
  }
}
