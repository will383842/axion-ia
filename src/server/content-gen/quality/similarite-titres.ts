// Ressemblance de deux titres. PUR : aucun import.

/**
 * Distance Levenshtein normalisée [0, 1] entre 2 chaînes lowercase.
 * 1 = identique, 0 = totalement différentes.
 */
export function levenshteinSimilarity(a: string, b: string): number {
  const sa = a.toLowerCase().trim();
  const sb = b.toLowerCase().trim();
  if (sa === sb) return 1;
  if (sa.length === 0 || sb.length === 0) return 0;

  const m = sa.length;
  const n = sb.length;
  // Matrix DP
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i]![0] = i;
  for (let j = 0; j <= n; j++) dp[0]![j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = sa[i - 1] === sb[j - 1] ? 0 : 1;
      dp[i]![j] = Math.min(
        (dp[i - 1]?.[j] ?? 0) + 1,
        (dp[i]?.[j - 1] ?? 0) + 1,
        (dp[i - 1]?.[j - 1] ?? 0) + cost,
      );
    }
  }
  const distance = dp[m]![n]!;
  const maxLen = Math.max(m, n);
  return 1 - distance / maxLen;
}
