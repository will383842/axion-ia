/**
 * R14 : relevé hebdomadaire comparé à la référence (`CLOUDFLARE_DERIVE_REFERENCE`, JSON recopié
 * depuis le dépôt privé). ÉTEINT sans `CLOUDFLARE_DERIVE_ENABLED="true"`. Aucune migration :
 * instantané dans `ContentGenConfig` (`seo:cloudflare-derive`). Tant que le résultat n'est pas
 * « ok », le relevé est refait chaque jour.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { comparerReglages, lireReference, releverReglages } from "./releve";

export const CLE_CONFIG_DERIVE = "seo:cloudflare-derive";
const PERIODE_JOURS = 7;

export type IssueDerive =
  | { readonly issue: "saute"; readonly motif: "eteint" | "recent" }
  | { readonly issue: "fait"; readonly etat: "ok" | "ecart" | "indisponible" };

export interface DepsDerive {
  readonly prisma: Pick<PrismaClient, "contentGenConfig">;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly fetchFn?: typeof fetch;
  readonly maintenant?: () => Date;
}

export async function tacheCloudflareDerive(deps: DepsDerive): Promise<IssueDerive> {
  const env = deps.env ?? process.env;
  if (env["CLOUDFLARE_DERIVE_ENABLED"] !== "true") return { issue: "saute", motif: "eteint" };
  const leJour = (deps.maintenant?.() ?? new Date()).toISOString().slice(0, 10);

  const avant = (
    await deps.prisma.contentGenConfig.findUnique({ where: { key: CLE_CONFIG_DERIVE } })
  )?.value as { leJour?: unknown; etat?: unknown } | undefined;
  if (avant?.etat === "ok" && typeof avant.leJour === "string") {
    const age = (Date.parse(leJour) - Date.parse(avant.leJour)) / 86_400_000;
    if (age < PERIODE_JOURS) return { issue: "saute", motif: "recent" };
  }

  const releve = await releverReglages({ env, ...(deps.fetchFn ? { fetchFn: deps.fetchFn } : {}) });
  const reference = lireReference(env["CLOUDFLARE_DERIVE_REFERENCE"]);
  let etat: "ok" | "ecart" | "indisponible" = "indisponible";
  let ecarts: readonly string[] = [];
  if (releve.statut === "ok" && reference) {
    const c = comparerReglages(reference, releve.reglages);
    ecarts = c.ecarts;
    // « ok » exige que CHAQUE réglage de la référence ait été lu.
    if (ecarts.length > 0) etat = "ecart";
    else if (c.compares === Object.keys(reference).length) etat = "ok";
  }
  const value = JSON.parse(
    JSON.stringify({
      leJour,
      etat,
      ecarts,
      ...(releve.statut === "ok"
        ? { reglages: releve.reglages, illisibles: releve.illisibles }
        : { raison: releve.raison }),
    }),
  ) as object;
  await deps.prisma.contentGenConfig.upsert({
    where: { key: CLE_CONFIG_DERIVE },
    update: { value },
    create: {
      key: CLE_CONFIG_DERIVE,
      value,
      description: "Réglages Cloudflare relevés et écarts à la référence (R14)",
    },
  });
  return { issue: "fait", etat };
}
