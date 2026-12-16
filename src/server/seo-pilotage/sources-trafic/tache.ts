/**
 * Tâche hebdomadaire `sources-trafic` (R18). ÉTEINTE par défaut : `SOURCES_TRAFIC_ENABLED="true"`
 * exact. Écrit l'instantané `seo:sources-trafic` dans `contentGenConfig` (stockage existant, aucune
 * migration) et rend les alertes calculées. Des nombres et des motifs fixes ; jamais de clé ni d'URL.
 * Le branchement sur la file (cadence hebdomadaire) reste à faire côté worker.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import type { Alerte } from "../alertes/detecteurs";
import { alertesSourcesTrafic } from "./alertes";
import { lireSourcesTrafic } from "./releve";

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
  const json = JSON.parse(
    JSON.stringify({ calculeLe: maintenant.toISOString(), ...resultat }),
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
