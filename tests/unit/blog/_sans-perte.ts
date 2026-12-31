/** Aides d'essai : aucun mot perdu entre le corps d'origine et le rendu, ancres valides et uniques. */
import { texteLisible } from "@/lib/seo/gabarits-articles-jsonld";

/** Chaque morceau de texte du corps d'origine doit se retrouver à l'écran. */
export function morceauxPerdus(origine: string, rendu: string): string[] {
  const plat = (h: string) =>
    texteLisible(h.replace(/<\/?(?:span|b|a|em|strong|small)\b[^>]*>/g, ""))
      .replace(/[\s\u00a0\u202f\u2060]+/g, " ")
      .replace(/\u2011/g, "-");
  const vu = plat(rendu);
  return origine
    .split(/<[^>]+>/)
    .map((t) => plat(t).trim())
    .filter((t) => t.length > 1 && !vu.includes(t));
}

/** Liens `#…` sans cible, et `id` présents deux fois. */
export function defautsAncres(rendu: string): { orphelins: string[]; doublons: string[] } {
  const sansSprite = rendu.replace(/<(script|style|svg)\b[\s\S]*?<\/\1>/g, "");
  const ids = [...sansSprite.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]!);
  const liens = [...sansSprite.matchAll(/<a\b[^>]*\shref="#([^"]+)"/g)].map((m) => m[1]!);
  return {
    orphelins: liens.filter((l) => !ids.includes(l)),
    doublons: ids.filter((id, i) => ids.indexOf(id) !== i),
  };
}
