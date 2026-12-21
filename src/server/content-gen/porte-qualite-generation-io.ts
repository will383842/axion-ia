/**
 * `errorMessage` du job à la génération : la carte « À relire » dit vrai AVANT toute approbation,
 * et ne garde jamais une cause périmée (après « Demander des modifications », le message d'une
 * retenue précédente `porte_…` est effacé tant que la nouvelle sortie ne porte pas la barrière).
 */

import { prisma } from "@/lib/prisma";
import type { BarriereRelecture } from "@/server/content-gen/quality/barrieres-publication";

/** `porte_controle_generation:B07,B11` si la barrière « porte-qualite » est présente, sinon `null`. */
export function codePorteControleGeneration(
  barrieres: ReadonlyArray<BarriereRelecture>,
): string | null {
  const b = barrieres.find((x) => x.code === "porte-qualite");
  const ids = (b?.detail as { ids?: unknown } | undefined)?.ids;
  if (!Array.isArray(ids)) return null;
  const propres = ids.filter((i): i is string => typeof i === "string" && i !== "");
  return propres.length > 0 ? `porte_controle_generation:${propres.join(",")}`.slice(0, 200) : null;
}

/** Efface un `errorMessage` `porte_*` devenu faux. Fail-soft : ne lève jamais. */
export async function purgerMessagePorteObsolete(
  jobId: string,
  env: Readonly<Record<string, string | undefined>> = process.env,
): Promise<void> {
  // Drapeau éteint : aucune écriture de plus par génération.
  if (env.CONTENT_PORTE_QUALITE !== "true") return;
  try {
    await prisma.contentGenJob.updateMany({
      where: { id: jobId, errorMessage: { startsWith: "porte_" } },
      data: { errorMessage: null },
    });
  } catch {
    // Un message périmé ne bloque jamais la génération.
  }
}
