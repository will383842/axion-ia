import { trackCost } from "./cost-tracker";

/**
 * Constat 5 (audit CG 2026-12-16) — dépenses des services tiers hors modèle de texte
 * (embeddings Voyage, scan Originality.ai) inscrites au registre des dépenses.
 *
 * ⚠️ `ProviderKey` ne porte ni `voyage` ni `originality` et AUCUNE migration n'est permise
 * dans ce lot : ces dépenses sont donc rangées sous `perplexity` (le fournisseur « données »,
 * sans rapport avec le texte), et le nom du service figure dans `model`. Elles n'alimentent
 * ainsi jamais le plafond d'`openai` qui, lui, arrête la génération. Si Will crée plus tard
 * `voyage` / `originality` dans l'énumération, ce fichier est le seul à changer.
 *
 * Fail-soft : `trackCost` peut lever (hors P2021/P2025/connexion) ; un coût non inscrit ne doit
 * jamais faire échouer une génération déjà payée.
 */
const FOURNISSEUR_REGISTRE = "perplexity" as const;

/** Voyage `voyage-3` : 0,06 $ par million de jetons. */
export const PRIX_VOYAGE_USD_PAR_MILLION_JETONS = 0.06;

export function coutEmbeddingUsd(tokensUsed: number): number {
  if (!Number.isFinite(tokensUsed) || tokensUsed <= 0) return 0;
  return (tokensUsed * PRIX_VOYAGE_USD_PAR_MILLION_JETONS) / 1_000_000;
}

async function inscrire(args: Parameters<typeof trackCost>[0]): Promise<void> {
  try {
    await trackCost(args);
  } catch (err) {
    console.warn(
      "[couts-tiers] inscription au registre échouée:",
      err instanceof Error ? err.message : String(err),
    );
  }
}

/** Embedding réel seulement : un embedding « -stub » (sans clé) n'a rien coûté. */
export async function inscrireCoutEmbedding(args: {
  readonly jobId?: string;
  readonly model: string;
  readonly modelVersion: string;
  readonly tokensUsed: number;
}): Promise<void> {
  if (args.modelVersion.endsWith("-stub")) return;
  await inscrire({
    ...(args.jobId ? { jobId: args.jobId } : {}),
    provider: FOURNISSEUR_REGISTRE,
    model: `voyage:${args.model}`,
    tokensInput: Math.max(0, Math.trunc(args.tokensUsed)),
    tokensOutput: 0,
    costUsd: coutEmbeddingUsd(args.tokensUsed),
  });
}

/** Scan Originality.ai : rien à inscrire en repli (sans clé) ou à coût nul. */
export async function inscrireCoutOriginality(args: {
  readonly jobId?: string;
  readonly costUsd: number;
  readonly fallback: boolean;
}): Promise<void> {
  if (args.fallback || !(args.costUsd > 0)) return;
  await inscrire({
    ...(args.jobId ? { jobId: args.jobId } : {}),
    provider: FOURNISSEUR_REGISTRE,
    model: "originality-ai",
    tokensInput: 0,
    tokensOutput: 0,
    costUsd: args.costUsd,
  });
}
