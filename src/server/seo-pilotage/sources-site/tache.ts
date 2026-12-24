/**
 * Tâche quotidienne `sources-site` (lot 31). ÉTEINTE par défaut : `SOURCES_SITE_ENABLED="true"` exact.
 * Lit Plausible (visites par page venues des moteurs et des IA, conversions) et Sentry (erreurs par
 * chemin public), écrit l'instantané `seo:sources-site`, puis signale à IndexNow les modifications
 * appliquées (second interrupteur, voir `indexnow.ts`). Une source absente vaut « indisponible ».
 * Des nombres et des motifs fixes dans les journaux : jamais une clé, une URL ni une requête.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { enDate, enJour, ajouterJours } from "../ingestion/dates";
import { enregistrerPoint, resumerSourcesSite } from "../series/ecrire";
import { signalerModificationsIndexNow, type IssueIndexNow } from "./indexnow";
import { lireObjectifs28j, lirePagesArrivee28j, lirePlausible } from "./plausible";
import { lireSentry } from "./sentry";
import type { InstantaneSourcesSite } from "./types";

export const CLE_INSTANTANE_SOURCES_SITE = "seo:sources-site";
const FENETRE_INDEXEES_JOURS = 28;

export function sourcesSiteActif(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["SOURCES_SITE_ENABLED"] === "true";
}

/** G1 : conversions par page d'arrivée × objectif. `PROSPECTS_OBJECTIFS_ENABLED="true"` exact ; ÉTEINT par défaut. */
export function objectifsActifs(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["PROSPECTS_OBJECTIFS_ENABLED"] === "true";
}

type Base = Pick<PrismaClient, "contentGenConfig" | "gscPageJour" | "seoModification">;

export type IssueSourcesSite =
  | { readonly issue: "saute"; readonly motif: string }
  | {
      readonly issue: "fait";
      readonly plausible: "ok" | "indisponible";
      readonly sentry: "ok" | "indisponible";
      readonly alertes: number;
      readonly indexnow: IssueIndexNow;
    };

export async function tacheSourcesSite(deps: {
  readonly prisma: Base;
  readonly maintenant?: Date;
}): Promise<IssueSourcesSite> {
  if (!sourcesSiteActif()) return { issue: "saute", motif: "sources_site_eteint" };
  const maintenant = deps.maintenant ?? new Date();

  // Pages « indexées » : celles qui ont eu des impressions web dans la fenêtre (même lecture que le dossier).
  let indexes = new Set<string>();
  try {
    const debut = ajouterJours(enJour(maintenant), -FENETRE_INDEXEES_JOURS);
    const l = await deps.prisma.gscPageJour.groupBy({
      by: ["chemin"],
      where: { typeRecherche: "web", date: { gte: enDate(debut) } },
      _sum: { impressions: true },
    });
    indexes = new Set(l.filter((x) => (x._sum.impressions ?? 0) > 0).map((x) => x.chemin));
  } catch {
    // Sans la liste, l'alerte n'a rien à comparer : les chiffres Sentry restent écrits.
  }

  // Trois lectures en parallèle (Plausible 7 j, Plausible pages d'arrivée 28 j = 2 requêtes, Sentry) :
  // au plus 4 requêtes sortantes par passage, une fois par jour (cadence « sources-site »), chacune
  // limitée à 5 s. Aucune boucle : le débit reste négligeable pour l'hôte Plausible.
  // G1 : deux requêtes de plus (objectifs × page d'arrivée, objectifs par jour) SEULEMENT si allumé.
  const [plausible, pagesArrivee28j, sentry, objectifs28j] = await Promise.all([
    lirePlausible(),
    lirePagesArrivee28j(),
    lireSentry(indexes),
    objectifsActifs() ? lireObjectifs28j() : Promise.resolve(undefined),
  ]);
  const valeur: InstantaneSourcesSite = {
    calculeLe: maintenant.toISOString(),
    plausible,
    pagesArrivee28j,
    ...(objectifs28j ? { objectifs28j } : {}),
    sentry,
  };
  const json = JSON.parse(JSON.stringify(valeur)) as object;
  await deps.prisma.contentGenConfig.upsert({
    where: { key: CLE_INSTANTANE_SOURCES_SITE },
    update: { value: json },
    create: {
      key: CLE_INSTANTANE_SOURCES_SITE,
      value: json,
      description: "Visites par origine (moteurs, IA) et erreurs par page (lot 31)",
    },
  });

  await enregistrerPoint(deps.prisma, "sources-site", resumerSourcesSite(valeur), maintenant);

  let indexnow: IssueIndexNow;
  try {
    indexnow = await signalerModificationsIndexNow({ prisma: deps.prisma, maintenant });
  } catch {
    indexnow = { issue: "saute", motif: "indexnow_en_erreur" };
  }
  return {
    issue: "fait",
    plausible: plausible.statut,
    sentry: sentry.statut,
    alertes: sentry.statut === "ok" ? sentry.alertes.length : 0,
    indexnow,
  };
}
