/**
 * Tâche `gsc-horaire` (P-gsc-4) : affichages et clics du site HEURE PAR HEURE (`hourly_all`, web),
 * sur les 3 derniers jours, rangés dans UNE ligne de `ContentGenConfig` (clé `gsc:horaire`,
 * 72 points au plus). Une seule requête par passage, sans page ni requête d'internaute.
 *
 * ÉTEINTE PAR DÉFAUT : sans `GSC_HORAIRE_ENABLED="true"` exact, saut avant tout appel.
 * Sur échec (quota, refus, réseau) ou réponse vide : rien n'est écrit, le dernier relevé est gardé.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";

import {
  gscSearchAnalytics,
  type GscLotDeps,
  type GscLotResultat,
  type GscSearchAnalyticsParams,
} from "../adaptateur/axion-server-content-gen-seo-gsc-client";
import { ajouterJours } from "./dates";
import { cleParPropriete, estProprieteActuelle, resoudreSiteUrl } from "../adaptateur/propriete";

export const CLE_HORAIRE = "gsc:horaire";
export const POINTS_HORAIRES_MAX = 72;

export interface PointHoraire {
  /** Début de l'heure, tel que rendu par Google (ISO avec décalage). */
  readonly heure: string;
  readonly clics: number;
  readonly impressions: number;
  /** Heure encore incomplète chez Google. */
  readonly partiel: boolean;
}

export interface ValeurHoraire {
  readonly calculeLe: string;
  readonly points: ReadonlyArray<PointHoraire>;
}

export interface DepsHoraire {
  /** P-gsc-12 : autre propriété (défaut : la propriété actuelle). */
  readonly propriete?: string;
  readonly prisma: Pick<PrismaClient, "contentGenConfig">;
  readonly recherche?: (p: GscSearchAnalyticsParams, d?: GscLotDeps) => Promise<GscLotResultat>;
  readonly maintenant?: () => Date;
  readonly env?: Readonly<Record<string, string | undefined>>;
}

export type IssueHoraire =
  | { readonly issue: "saute"; readonly motif: string }
  | { readonly issue: "fait"; readonly points: number; readonly partiels: number };

/** Les dates de Search Console sont celles du Pacifique. */
const jourPacifique = (d: Date): string =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(d);

const n = (v: unknown): number =>
  typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.round(v) : 0;

export async function tacheHoraire(deps: DepsHoraire): Promise<IssueHoraire> {
  if ((deps.env ?? process.env)["GSC_HORAIRE_ENABLED"] !== "true") {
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
  const cle = cleParPropriete(CLE_HORAIRE, propriete, env);
  const maintenant = (deps.maintenant ?? (() => new Date()))();
  const fin = jourPacifique(maintenant);
  const r = await recherche({
    startDate: ajouterJours(fin, -2),
    endDate: fin,
    dimensions: ["hour"],
    dataState: "hourly_all",
    type: "web",
  });
  if (r.etat !== "ok") return { issue: "saute", motif: r.etat };

  const debutPartiel = Date.parse(r.premiereHeureIncomplete ?? "");
  const points = r.rows
    .flatMap<PointHoraire>((l) => {
      const heure = l?.keys?.[0];
      if (typeof heure !== "string" || Number.isNaN(Date.parse(heure))) return [];
      return [
        {
          heure,
          clics: n(l.clicks),
          impressions: n(l.impressions),
          partiel: Date.parse(heure) >= debutPartiel,
        },
      ];
    })
    .sort((a, b) => Date.parse(a.heure) - Date.parse(b.heure))
    .slice(-POINTS_HORAIRES_MAX);
  // Un « ok » sans ligne ne vaut pas un relevé : le précédent reste affiché.
  if (points.length === 0) return { issue: "saute", motif: "vide" };

  const valeur: ValeurHoraire = { calculeLe: maintenant.toISOString(), points };
  const json = JSON.parse(JSON.stringify(valeur)) as object;
  await deps.prisma.contentGenConfig.upsert({
    where: { key: cle },
    update: { value: json },
    create: {
      key: cle,
      value: json,
      description: "Affichages et clics Google heure par heure (3 derniers jours)",
    },
  });
  return { issue: "fait", points: points.length, partiels: points.filter((p) => p.partiel).length };
}
