/**
 * Tâche `apparences-gsc` (lot 24) : relevé borné des « apparences dans les résultats »
 * (`searchAppearance`) par type de recherche, sur 90 jours, rangé dans UNE ligne de
 * `ContentGenConfig` (clé `gsc:apparences`). Aucune requête d'internaute. L'historique jour × type
 * (table `GscApparenceJour`) est écrit par `apparences-archive.ts`, derrière son propre interrupteur.
 *
 * L'API Search Console ne permet PAS de combiner `searchAppearance` avec une autre dimension.
 * On liste donc d'abord les apparences (dimension `searchAppearance` seule), puis on interroge
 * par date (dimension `date`) avec un filtre exact sur chaque apparence. Un type dont une requête
 * échoue est « indisponible » pour lui seul, jamais « 0 » ni à moitié rempli.
 *
 * ÉTEINTE PAR DÉFAUT : sans `GSC_APPARENCES_ENABLED="true"` exact, saut avant tout appel.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";

import {
  gscSearchAnalytics,
  TYPES_RECHERCHE,
  type GscLotDeps,
  type GscLotResultat,
  type GscSearchAnalyticsParams,
  type GscTypeRecherche,
} from "../adaptateur/axion-server-content-gen-seo-gsc-client";
import { archiveApparencesActive, archiverApparences, type ReleveWeb } from "./apparences-archive";
import { ajouterJours, enJour } from "./dates";
import { cleParPropriete, estProprieteActuelle, resoudreSiteUrl } from "../adaptateur/propriete";

export const CLE_APPARENCES = "gsc:apparences";
export const JOURS_APPARENCES = 90;
/** Borne dure par type : jamais plus de lignes que ça dans la ligne de config. */
export const LIGNES_MAX_PAR_TYPE = 2000;
/** Borne dure d'apparences interrogées par type (une requête par apparence). */
export const APPARENCES_MAX_PAR_TYPE = 20;
/** Les données finales ont ~3 jours de retard : la fenêtre se termine à J-3. */
const RETARD_JOURS = 3;

export interface LigneApparence {
  readonly date: string | null;
  readonly apparence: string;
  readonly clics: number;
  readonly impressions: number;
}

export interface ApparencesType {
  readonly etat: "ok" | "indisponible";
  readonly parDate: boolean;
  readonly lignes: ReadonlyArray<LigneApparence>;
  /**
   * Vrai quand la réponse dépassait `LIGNES_MAX_PAR_TYPE` : on a gardé les jours les PLUS RÉCENTS
   * (par date) ou les plus gros (sans date), jamais les plus anciens. Les lecteurs ne comparent
   * alors que des fenêtres entièrement couvertes.
   */
  readonly tronque?: boolean;
}

export interface ValeurApparences {
  readonly calculeLe: string;
  readonly debut: string;
  readonly fin: string;
  readonly types: Readonly<Record<string, ApparencesType>>;
}

export interface DepsApparences {
  /** P-gsc-12 : autre propriété (défaut : la propriété actuelle). */
  readonly propriete?: string;
  readonly prisma: Pick<PrismaClient, "contentGenConfig"> &
    Partial<Pick<PrismaClient, "gscApparenceJour">>;
  readonly recherche?: (p: GscSearchAnalyticsParams, d?: GscLotDeps) => Promise<GscLotResultat>;
  readonly maintenant?: () => Date;
  readonly env?: Readonly<Record<string, string | undefined>>;
}

export type IssueApparences =
  | { readonly issue: "saute"; readonly motif: string }
  | {
      readonly issue: "fait";
      readonly ok: number;
      readonly indisponibles: number;
      /** Types dont la réponse a dépassé la borne : seuls les jours les plus récents sont gardés. */
      readonly tronques: number;
    };

const n = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0);

function lignes(
  parApparence: ReadonlyArray<{ readonly apparence: string; readonly r: GscLotResultat }>,
): { readonly lignes: LigneApparence[]; readonly tronque: boolean } {
  const out: LigneApparence[] = [];
  for (const { apparence, r } of parApparence) {
    for (const l of r.rows) {
      const k = l?.keys;
      if (!Array.isArray(k) || typeof k[0] !== "string" || !k[0]) continue;
      out.push({
        date: k[0],
        apparence: apparence.slice(0, 60),
        clics: Math.round(n(l.clicks)),
        impressions: Math.round(n(l.impressions)),
      });
    }
  }
  if (out.length <= LIGNES_MAX_PAR_TYPE) return { lignes: out, tronque: false };
  // On garde les jours les plus récents, jamais les plus anciens.
  out.sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""));
  return { lignes: out.slice(-LIGNES_MAX_PAR_TYPE), tronque: true };
}

const fatal = (etat: string): boolean =>
  etat === "quota" || etat === "refus" || etat === "identifiants_absents";

export async function tacheApparences(deps: DepsApparences): Promise<IssueApparences> {
  if ((deps.env ?? process.env)["GSC_APPARENCES_ENABLED"] !== "true") {
    return { issue: "saute", motif: "eteinte" };
  }
  const env = deps.env ?? process.env;
  const { propriete } = deps;
  const actuelle = estProprieteActuelle(propriete, env);
  if (!actuelle && resoudreSiteUrl(propriete, env) === null) {
    return { issue: "saute", motif: "propriete_non_autorisee" };
  }
  const lire = deps.recherche ?? gscSearchAnalytics;
  // Propriété actuelle : appel strictement identique (un seul argument).
  const recherche: typeof lire = actuelle
    ? lire
    : (p, d) => lire(p, { ...d, ...(propriete ? { propriete } : {}) });
  const cle = cleParPropriete(CLE_APPARENCES, propriete, env);
  const maintenant = (deps.maintenant ?? (() => new Date()))();
  const fin = ajouterJours(enJour(maintenant), -RETARD_JOURS);
  const debut = ajouterJours(fin, -(JOURS_APPARENCES - 1));
  const base = { startDate: debut, endDate: fin, dataState: "final" as const, rowLimit: 5000 };

  const types: Record<string, ApparencesType> = {};
  // Relevé web gardé pour l'archive ; `null` tant qu'il n'est pas entièrement lu.
  let web: { releves: ReadonlyArray<ReleveWeb>; listeComplete: boolean } | null = null;
  for (const type of TYPES_RECHERCHE as ReadonlyArray<GscTypeRecherche>) {
    const liste = await recherche({ ...base, type, dimensions: ["searchAppearance"] });
    if (fatal(liste.etat)) return { issue: "saute", motif: liste.etat };
    if (liste.etat !== "ok") {
      types[type] = { etat: "indisponible", parDate: false, lignes: [] };
      continue;
    }
    const noms = liste.rows
      .map((l) => l?.keys?.[0])
      .filter((x): x is string => typeof x === "string" && x.length > 0)
      .slice(0, APPARENCES_MAX_PAR_TYPE);
    const parApparence: Array<{ apparence: string; r: GscLotResultat }> = [];
    let echec = false;
    for (const apparence of noms) {
      const r = await recherche({
        ...base,
        type,
        dimensions: ["date"],
        apparenceEquals: apparence,
      });
      if (fatal(r.etat)) return { issue: "saute", motif: r.etat };
      if (r.etat !== "ok") {
        echec = true;
        break;
      }
      parApparence.push({ apparence, r });
    }
    if (echec) {
      types[type] = { etat: "indisponible", parDate: false, lignes: [] };
      continue;
    }
    if (type === "web") {
      web = {
        releves: parApparence,
        listeComplete: liste.rows.length <= APPARENCES_MAX_PAR_TYPE,
      };
    }
    const l = lignes(parApparence);
    types[type] = {
      etat: "ok",
      parDate: true,
      lignes: l.lignes,
      ...(l.tronque ? { tronque: true } : {}),
    };
  }
  const valeur: ValeurApparences = {
    calculeLe: maintenant.toISOString(),
    debut,
    fin,
    types,
  };
  const json = JSON.parse(JSON.stringify(valeur)) as object;
  await deps.prisma.contentGenConfig.upsert({
    where: { key: cle },
    update: { value: json },
    create: {
      key: cle,
      value: json,
      description: "Apparences dans les résultats Google par type de recherche (lot 24, 90 jours)",
    },
  });
  // La table d'archive n'a pas de colonne de propriété : propriété actuelle seulement.
  if (actuelle && web && archiveApparencesActive(env)) {
    await archiverApparences({
      prisma: deps.prisma,
      recherche,
      debut,
      fin,
      maintenant,
      ...web,
    });
  }
  const ok = Object.values(types).filter((t) => t.etat === "ok").length;
  const tronques = Object.values(types).filter((t) => t.tronque === true).length;
  return { issue: "fait", ok, indisponibles: Object.keys(types).length - ok, tronques };
}
