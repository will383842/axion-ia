/**
 * Tâche `gsc-ia-generative` (P-gsc-2) : performances dans les fonctions d'IA générative de Google
 * (`scope: GENERATIVE_AI` de Search Analytics), sur 28 jours : par jour et par page. Les requêtes ne
 * sont pas demandées : Google refuse cette coupe.
 *
 * Stockage : UNE ligne de `ContentGenConfig` (clé `gsc:ia-generative`), à part des tables `gsc_*`.
 * `OVERALL` contient déjà l'IA : ces chiffres ne s'ajoutent JAMAIS aux totaux existants ; le total
 * de la même fenêtre est relu (sans `scope`) pour calculer la part.
 *
 * Refus de Google (400 : champ, combinaison ou type de recherche) : la coupe est « indisponible »
 * avec la raison, jamais 0 ; les autres continuent ; aucun réessai. Quota, accès refusé, identifiants
 * absents ou panne : saut, rien n'est écrit (le dernier relevé est gardé).
 *
 * ÉTEINTE PAR DÉFAUT : sans `SEO_GSC_IA_GENERATIVE_ENABLED="true"` exact, saut avant tout appel.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";

import {
  gscSearchAnalytics,
  type GscLotDeps,
  type GscLotResultat,
  type GscSearchAnalyticsParams,
  type GscSearchRow,
} from "../adaptateur/axion-server-content-gen-seo-gsc-client";
import { normaliserChemin } from "../donnees";
import { ajouterJours } from "./dates";

export const CLE_IA_GENERATIVE_API = "gsc:ia-generative";
export const JOURS_IA = 28;
/** Borne dure des lignes par page et par requête. */
export const LIGNES_MAX_IA = 200;

export interface JourIa {
  readonly jour: string;
  readonly impressions: number;
  readonly clics: number;
  /** Total (IA comprise) du même jour ; `null` si non lu. */
  readonly totalImpressions: number | null;
  readonly totalClics: number | null;
  /** Jour encore susceptible de changer chez Google. */
  readonly recent: boolean;
}
export interface PageIa {
  readonly chemin: string;
  readonly impressions: number;
  readonly clics: number;
}
export interface RequeteIa {
  readonly requete: string;
  readonly impressions: number;
  readonly clics: number;
}

export type SectionIa<T> =
  | { readonly etat: "ok"; readonly lignes: ReadonlyArray<T>; readonly tronque: boolean }
  | { readonly etat: "indisponible"; readonly raison: string };

export interface ValeurIaApi {
  readonly calculeLe: string;
  readonly debut: string;
  readonly fin: string;
  readonly jours: SectionIa<JourIa>;
  readonly pages: SectionIa<PageIa>;
  readonly requetes: SectionIa<RequeteIa>;
  /** Toujours 0 depuis que les requêtes ne sont plus demandées (forme du relevé conservée). */
  readonly requetesFiltrees: number;
}

export interface DepsIaApi {
  readonly prisma: Pick<PrismaClient, "contentGenConfig">;
  readonly recherche?: (p: GscSearchAnalyticsParams, d?: GscLotDeps) => Promise<GscLotResultat>;
  readonly maintenant?: () => Date;
  readonly env?: Readonly<Record<string, string | undefined>>;
}

export type IssueIaApi =
  | { readonly issue: "saute"; readonly motif: string }
  | { readonly issue: "fait"; readonly sections: number; readonly indisponibles: number };

const RAISON_REFUS =
  "Google refuse cette demande (400 : champ, combinaison ou type de recherche non accepté).";

export function iaGenerativeApiActive(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["SEO_GSC_IA_GENERATIVE_ENABLED"] === "true";
}

const jourPacifique = (d: Date): string =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(d);

const n = (v: unknown): number =>
  typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.round(v) : 0;

/** Arrêt du passage entier : rien n'est écrit. */
class Arret extends Error {}

function refusee(r: GscLotResultat): boolean {
  if (r.etat === "ok") return false;
  if (r.etat === "erreur" && r.statut === 400) return true;
  throw new Arret(r.etat);
}

/** Google répond 400 à la dimension « query » dans ce périmètre : on ne la demande plus. */
const REQUETES_NON_FOURNIES = {
  etat: "indisponible",
  raison: "Non fourni par Google.",
} as const;

const indisponible = { etat: "indisponible", raison: RAISON_REFUS } as const;

const cle = (l: GscSearchRow | undefined): string | null =>
  typeof l?.keys?.[0] === "string" && l.keys[0] ? l.keys[0] : null;

export async function tacheIaGenerativeApi(deps: DepsIaApi): Promise<IssueIaApi> {
  if (!iaGenerativeApiActive(deps.env)) return { issue: "saute", motif: "eteinte" };
  const recherche = deps.recherche ?? gscSearchAnalytics;
  const maintenant = (deps.maintenant ?? (() => new Date()))();
  const fin = jourPacifique(maintenant);
  const debut = ajouterJours(fin, -(JOURS_IA - 1));
  const base = { startDate: debut, endDate: fin, dataState: "all" as const };
  const ia = { ...base, scope: "GENERATIVE_AI" as const };
  try {
    // ── Par jour : IA, puis total (requête sans `scope`, identique à celles d'avant) ──
    const a = await recherche({ ...ia, dimensions: ["date"] });
    let jours: SectionIa<JourIa> = indisponible;
    if (!refusee(a)) {
      const t = await recherche({ ...base, dimensions: ["date"] });
      const total = refusee(t) ? null : new Map(t.rows.map((l) => [cle(l), l]));
      const parJour = new Map(a.rows.map((l) => [cle(l), l]));
      const dates = [...new Set([...(total?.keys() ?? []), ...parJour.keys()])]
        .filter((d): d is string => d !== null)
        .sort();
      const incomplet = a.premierJourIncomplet;
      jours = {
        etat: "ok",
        tronque: false,
        lignes: dates.map((jour) => {
          const i = parJour.get(jour);
          const tt = total?.get(jour);
          return {
            jour,
            impressions: n(i?.impressions),
            clics: n(i?.clicks),
            totalImpressions: total ? n(tt?.impressions) : null,
            totalClics: total ? n(tt?.clicks) : null,
            recent: incomplet !== undefined && jour >= incomplet,
          };
        }),
      };
    }

    // ── Par page ──
    const p = await recherche(
      { ...ia, dimensions: ["page"], rowLimit: LIGNES_MAX_IA },
      { pagesMax: 1 },
    );
    let pages: SectionIa<PageIa> = indisponible;
    if (!refusee(p)) {
      const parChemin = new Map<string, PageIa>();
      for (const l of p.rows) {
        const url = cle(l);
        const chemin = url ? normaliserChemin(url) : null;
        if (!chemin || chemin.length > 1000) continue;
        const cur = parChemin.get(chemin) ?? { chemin, impressions: 0, clics: 0 };
        parChemin.set(chemin, {
          chemin,
          impressions: cur.impressions + n(l.impressions),
          clics: cur.clics + n(l.clicks),
        });
      }
      pages = {
        etat: "ok",
        tronque: !p.complet,
        lignes: [...parChemin.values()]
          .sort((x, y) => y.impressions - x.impressions)
          .slice(0, LIGNES_MAX_IA),
      };
    }

    const valeur: ValeurIaApi = {
      calculeLe: maintenant.toISOString(),
      debut,
      fin,
      jours,
      pages,
      requetes: REQUETES_NON_FOURNIES,
      requetesFiltrees: 0,
    };
    const json = JSON.parse(JSON.stringify(valeur)) as object;
    await deps.prisma.contentGenConfig.upsert({
      where: { key: CLE_IA_GENERATIVE_API },
      update: { value: json },
      create: {
        key: CLE_IA_GENERATIVE_API,
        value: json,
        description: "Performances dans l'IA générative de Google (Search Console, 28 jours)",
      },
    });
    const sections = [jours, pages];
    const indisponibles = sections.filter((s) => s.etat === "indisponible").length;
    return { issue: "fait", sections: sections.length - indisponibles, indisponibles };
  } catch (err) {
    if (err instanceof Arret) return { issue: "saute", motif: err.message };
    throw err;
  }
}
