/**
 * Tâche hebdomadaire `sources-trafic` (R18). ÉTEINTE par défaut : `SOURCES_TRAFIC_ENABLED="true"`
 * exact. Écrit l'instantané `seo:sources-trafic` dans `contentGenConfig` (stockage existant, aucune
 * migration) et rend les alertes calculées. Des nombres et des motifs fixes ; jamais de clé ni d'URL.
 * La tâche « alertes » relit cet instantané (`lireAlertesSourcesTrafic`) pour l'envoi.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import type { Alerte } from "../alertes/detecteurs";
import { alertesSourcesTrafic } from "./alertes";
import { ajouterSemaine, seChevauchent } from "./historique";
import { lireSourcesTrafic } from "./releve";
import type { SemaineSources } from "./types";

export const CLE_INSTANTANE_SOURCES_TRAFIC = "seo:sources-trafic";

export function sourcesTraficActif(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["SOURCES_TRAFIC_ENABLED"] === "true";
}

type Base = Pick<PrismaClient, "contentGenConfig">;

export type IssueSourcesTrafic =
  | { readonly issue: "saute"; readonly motif: string }
  | { readonly issue: "fait"; readonly alertes: readonly Alerte[] };

export async function tacheSourcesTrafic(deps: {
  readonly prisma: Base;
  readonly maintenant?: Date;
}): Promise<IssueSourcesTrafic> {
  if (!sourcesTraficActif()) return { issue: "saute", motif: "sources_trafic_eteint" };
  const maintenant = deps.maintenant ?? new Date();
  const resultat = await lireSourcesTrafic(process.env, undefined, () => maintenant);
  if (resultat.statut !== "ok") return { issue: "saute", motif: resultat.raison };
  // L'historique est relu AVANT d'écrire : une lecture en échec lève, et rien n'est écrasé.
  const ligne = await deps.prisma.contentGenConfig.findUnique({
    where: { key: CLE_INSTANTANE_SOURCES_TRAFIC },
  });
  const avant = (ligne?.value as { historique?: unknown } | null)?.historique;
  let historique = Array.isArray(avant) ? (avant as SemaineSources[]) : [];
  historique = ajouterSemaine(historique, resultat.courante);
  // La semaine précédente comble un trou, sans remplacer ni recouvrir un relevé déjà gardé.
  const p = resultat.precedente;
  if (p && !historique.some((s) => seChevauchent(s, p))) {
    historique = ajouterSemaine(historique, p);
  }
  const json = JSON.parse(
    JSON.stringify({ calculeLe: maintenant.toISOString(), ...resultat, historique }),
  ) as object;
  await deps.prisma.contentGenConfig.upsert({
    where: { key: CLE_INSTANTANE_SOURCES_TRAFIC },
    update: { value: json },
    create: {
      key: CLE_INSTANTANE_SOURCES_TRAFIC,
      value: json,
      description: "Visites et conversions par source (autres moteurs, IA), comptes agrégés (R18)",
    },
  });
  return {
    issue: "fait",
    alertes: alertesSourcesTrafic(resultat.courante, resultat.precedente),
  };
}

/** Âge maximal d'un instantané pour qu'il puisse encore alerter (tâche hebdomadaire). */
const AGE_MAX_MS = 8 * 86_400_000;

/**
 * Alertes du dernier instantané, pour la tâche « alertes ». Éteint, absent, périmé ou illisible :
 * aucune alerte.
 */
export async function lireAlertesSourcesTrafic(
  prisma: Base,
  maintenant: Date,
  env: Readonly<Record<string, string | undefined>> = process.env,
): Promise<Alerte[]> {
  if (!sourcesTraficActif(env)) return [];
  try {
    const ligne = await prisma.contentGenConfig.findUnique({
      where: { key: CLE_INSTANTANE_SOURCES_TRAFIC },
    });
    const v = ligne?.value as {
      calculeLe?: unknown;
      courante?: SemaineSources;
      precedente?: SemaineSources | null;
    } | null;
    if (!v || typeof v.calculeLe !== "string") return [];
    const age = maintenant.getTime() - Date.parse(v.calculeLe);
    if (!(age <= AGE_MAX_MS)) return [];
    return alertesSourcesTrafic(v.courante ?? null, v.precedente ?? null);
  } catch {
    return [];
  }
}
