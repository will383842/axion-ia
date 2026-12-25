/**
 * Contexte de génération rangé dans un brouillon. Module PUR : il n'importe ni BullMQ ni Prisma,
 * pour que la publication et la console puissent le lire sans charger la file.
 */

/** Clé du contexte de génération (mot-clé, intention, gabarit) rangé dans le brouillon. */
export const CLE_CONTEXTE_GENERATION = "contexteGeneration";

/** Ce que la sélection a décidé AVANT de payer : la reprise le réutilise sans resélectionner. */
export interface ContexteGeneration {
  readonly resolvedKeyword?: string;
  readonly targetSearchIntent?: string;
  readonly templateId?: string;
}

/** Contexte rangé dans un brouillon (à n'appeler que si `reprendreBrouillon` a rendu une sortie). */
export function contexteDuBrouillon(
  prev: Record<string, unknown> | null | undefined,
): ContexteGeneration {
  const c = prev?.[CLE_CONTEXTE_GENERATION];
  if (typeof c !== "object" || c === null) return {};
  const r = c as Record<string, unknown>;
  const str = (k: string): string | undefined =>
    typeof r[k] === "string" && r[k] ? (r[k] as string) : undefined;
  const resolvedKeyword = str("resolvedKeyword");
  const targetSearchIntent = str("targetSearchIntent");
  const templateId = str("templateId");
  return {
    ...(resolvedKeyword ? { resolvedKeyword } : {}),
    ...(targetSearchIntent ? { targetSearchIntent } : {}),
    ...(templateId ? { templateId } : {}),
  };
}
