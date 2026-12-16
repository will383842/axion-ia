import { createHash } from "node:crypto";

/**
 * Empreinte courte (12 premiers caractères du SHA-256) d'une clé IndexNow : même calcul que
 * `scripts/seo/empreinte-cle.sh`. Permet de comparer la clé du conteneur worker à celle du secret
 * GitHub et du fichier statique sans jamais écrire la clé.
 */
export function empreinteCleIndexNow(cle: string): string {
  return createHash("sha256").update(cle, "utf8").digest("hex").slice(0, 12);
}

/** Ligne unique de journal au démarrage du worker : empreinte, jamais la clé. */
export function ligneJournalCleIndexNow(env: Readonly<Record<string, string | undefined>>): string {
  const cle = env["INDEXNOW_KEY"];
  if (!cle) return "indexnow: clé absente";
  return `indexnow: empreinte ${empreinteCleIndexNow(cle)}`;
}
