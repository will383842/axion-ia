/**
 * Tâche hebdomadaire `etalonnage-marque` (P-gsc-5) : compare la part « marque » de l'heuristique
 * `estRequeteMarque` au classement OFFICIEL de la Search Console (`brandedClassification`).
 *
 * Une seule requête `date × brandedClassification` sur 28 jours. Zéro ligne (propriété sans volume
 * suffisant) : on stocke « indisponible pour la propriété » et tout reste sur l'heuristique. Sinon
 * on stocke les parts officielles et l'écart avec l'heuristique dans `ContentGenConfig`
 * (`gsc:marque:etalonnage`). Aucune migration, aucun texte de requête stocké (parts seulement).
 * Les appelants de `estRequeteMarque` ne changent pas.
 *
 * ÉTEINTE PAR DÉFAUT : sans `GSC_MARQUE_OFFICIELLE_ENABLED="true"` exact, saut avant tout appel.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";

import {
  gscSearchAnalytics,
  type GscLotDeps,
  type GscLotResultat,
  type GscSearchAnalyticsParams,
} from "../adaptateur/axion-server-content-gen-seo-gsc-client";
import { ajouterJours, enJour } from "../ingestion/dates";
import { lireRequetesParPage, type LecteurRequetesGoogle } from "../lecture-unique/requetes-google";
import { estRequeteMarque, partMarqueOfficielle, type PartMarqueOfficielle } from "./intention";
import { cleParPropriete, estProprieteActuelle, resoudreSiteUrl } from "../adaptateur/propriete";

export const CLE_ETALONNAGE_MARQUE = "gsc:marque:etalonnage";
export const JOURS_ETALONNAGE = 28;
const RETARD_JOURS = 3;

export interface PartsHeuristique {
  readonly impressions: number | null;
  readonly clics: number | null;
}

export type ValeurEtalonnage =
  | {
      readonly etat: "indisponible";
      readonly motif: "indisponible pour la propriete";
      readonly calculeLe: string;
      readonly debut: string;
      readonly fin: string;
    }
  | {
      readonly etat: "ok";
      readonly calculeLe: string;
      readonly debut: string;
      readonly fin: string;
      readonly officielle: PartMarqueOfficielle;
      readonly heuristique: PartsHeuristique;
      /** officielle − heuristique, en points de part (−1..1) ; `null` si l'une des deux manque. */
      readonly ecart: { readonly impressions: number | null; readonly clics: number | null };
    };

export interface DepsEtalonnage {
  /** P-gsc-12 : autre propriété (défaut : la propriété actuelle). */
  readonly propriete?: string;
  readonly prisma: Pick<PrismaClient, "contentGenConfig"> & LecteurRequetesGoogle;
  readonly recherche?: (p: GscSearchAnalyticsParams, d?: GscLotDeps) => Promise<GscLotResultat>;
  readonly maintenant?: () => Date;
  readonly env?: Readonly<Record<string, string | undefined>>;
}

export type IssueEtalonnage =
  | { readonly issue: "saute"; readonly motif: string }
  | { readonly issue: "fait"; readonly etat: "ok" | "indisponible" };

export function ecartParts(
  officielle: PartMarqueOfficielle,
  heuristique: PartsHeuristique,
): { impressions: number | null; clics: number | null } {
  const d = (a: number | null, b: number | null): number | null =>
    a === null || b === null ? null : Math.round((a - b) * 10_000) / 10_000;
  return {
    impressions: d(officielle.impressions, heuristique.impressions),
    clics: d(officielle.clics, heuristique.clics),
  };
}

/**
 * Part « marque » de l'heuristique, lue par le module canonique des requêtes Google (aucun second
 * calcul sur `gscPageRequeteJour`). `null` des deux parts si l'historique ne couvre pas la fenêtre.
 */
async function partsHeuristique(
  prisma: DepsEtalonnage["prisma"],
  maintenant: () => Date,
): Promise<PartsHeuristique> {
  const lignes = await lireRequetesParPage(prisma, { jours: JOURS_ETALONNAGE, maintenant });
  if (lignes === null) return { impressions: null, clics: null };
  let marque = { c: 0, i: 0 };
  let total = { c: 0, i: 0 };
  for (const l of lignes) {
    total = { c: total.c + l.clics, i: total.i + l.impressions };
    if (estRequeteMarque(l.requete))
      marque = { c: marque.c + l.clics, i: marque.i + l.impressions };
  }
  return {
    impressions: total.i > 0 ? marque.i / total.i : null,
    clics: total.c > 0 ? marque.c / total.c : null,
  };
}

export async function tacheEtalonnageMarque(deps: DepsEtalonnage): Promise<IssueEtalonnage> {
  if ((deps.env ?? process.env)["GSC_MARQUE_OFFICIELLE_ENABLED"] !== "true") {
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
  const cle = cleParPropriete(CLE_ETALONNAGE_MARQUE, propriete, env);
  const maintenant = (deps.maintenant ?? (() => new Date()))();
  const fin = ajouterJours(enJour(maintenant), -RETARD_JOURS);
  const debut = ajouterJours(fin, -(JOURS_ETALONNAGE - 1));

  const r = await recherche({
    startDate: debut,
    endDate: fin,
    dimensions: ["date", "brandedClassification"],
    dataState: "final",
    rowLimit: 5000,
  });
  if (r.etat !== "ok") return { issue: "saute", motif: r.etat };

  const lignes = r.rows.flatMap((l) => {
    const k = l?.keys;
    if (!Array.isArray(k) || typeof k[1] !== "string") return [];
    return [
      {
        classification: k[1],
        clics: typeof l.clicks === "number" ? l.clicks : 0,
        impressions: typeof l.impressions === "number" ? l.impressions : 0,
      },
    ];
  });
  const officielle = partMarqueOfficielle(lignes);
  const calculeLe = maintenant.toISOString();

  let valeur: ValeurEtalonnage;
  if (officielle === null) {
    valeur = {
      etat: "indisponible",
      motif: "indisponible pour la propriete",
      calculeLe,
      debut,
      fin,
    };
  } else {
    // La table des requêtes est celle de la propriété actuelle : indisponible pour une autre.
    const heuristique = actuelle
      ? await partsHeuristique(deps.prisma, () => maintenant)
      : { impressions: null, clics: null };
    valeur = {
      etat: "ok",
      calculeLe,
      debut,
      fin,
      officielle,
      heuristique,
      ecart: ecartParts(officielle, heuristique),
    };
  }
  const json = JSON.parse(JSON.stringify(valeur)) as object;
  await deps.prisma.contentGenConfig.upsert({
    where: { key: cle },
    update: { value: json },
    create: {
      key: cle,
      value: json,
      description: "Part marque officielle (Search Console) et écart avec l'heuristique, 28 jours",
    },
  });
  return { issue: "fait", etat: valeur.etat };
}
