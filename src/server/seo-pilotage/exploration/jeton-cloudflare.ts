/**
 * Jeton de LECTURE des statistiques Cloudflare (droit « Analytics : lecture » seul).
 *
 * Il est dédié : `CLOUDFLARE_API_TOKEN` est le jeton de PURGE du cache (droit d'écriture). Les
 * lecteurs du pilotage SEO ne doivent jamais s'en servir, même à défaut : sans repli, un jeton de
 * lecture absent donne « indisponible » et rien d'autre.
 */
export const RAISON_JETON_LECTURE_ABSENT =
  "Jeton ou zone Cloudflare non configurés (indisponible : jeton lecture absent).";

export function jetonAnalytiqueCloudflare(
  env: Readonly<Record<string, string | undefined>>,
): string | null {
  const jeton = env["CLOUDFLARE_ANALYTICS_TOKEN"];
  return jeton ? jeton : null;
}
