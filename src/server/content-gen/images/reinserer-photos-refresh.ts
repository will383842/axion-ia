/**
 * F130 — Régénération en place : le nouveau corps est écrit sans photos, donc les photos créditées
 * de l'ancien corps disparaissaient. Fonction PURE : reprend au plus 2 `<figure>` Unsplash de
 * l'ancien corps (alt et crédit intacts, copiés tels quels ; seulement si le figcaption contient un lien unsplash.com), devant des H2 bien répartis du nouveau
 * corps. Aucune recherche. Jamais une photo déjà présente dans le nouveau corps ni celle de
 * l'en-tête ; le total de photos du corps ne dépasse pas 2. Au moindre doute : corps inchangé.
 */
import { photoKeyFromUrl } from "./photo-quality";

export const MAX_PHOTOS_REPRISES = 2;

const FIGURE_RE = /<figure\b[^>]*>[\s\S]*?<\/figure>/gi;

function figcaptionPorteLienUnsplash(figure: string): boolean {
  const legende = /<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/i.exec(figure)?.[1];
  if (!legende) return false;
  return /<a\b[^>]*\bhref\s*=\s*["'](?:https?:)?\/\/(?:[a-z0-9-]+\.)*unsplash\.com(?:[/?#"'][^"']*)?["']/i.test(
    legende,
  );
}

/** `<figure>` de l'ancien corps portant une photo Unsplash, dédoublonnées, dans l'ordre. */
export function figuresUnsplashDe(html: string): Array<{ figure: string; cle: string }> {
  const vues = new Set<string>();
  const out: Array<{ figure: string; cle: string }> = [];
  for (const m of html.matchAll(FIGURE_RE)) {
    const figure = m[0];
    const src = /<img\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/i.exec(figure)?.[1];
    const cle = photoKeyFromUrl(src);
    if (!cle || vues.has(cle)) continue;
    // Sans lien de crédit Unsplash dans le figcaption, la figure n'est pas reprise : on ne
    // republie pas une photo dont le crédit manque.
    if (!figcaptionPorteLienUnsplash(figure)) continue;
    vues.add(cle);
    out.push({ figure, cle });
  }
  return out;
}

/** Index des H2 devant lesquels insérer `n` figures : jamais le 1er, répartis sur le corps. */
function indicesRepartis(nbH2: number, n: number): number[] {
  const dispo = nbH2 - 1; // H2 d'indices 1..nbH2-1
  if (dispo < 1 || n < 1) return [];
  const k = Math.min(n, dispo);
  const out: number[] = [];
  for (let i = 1; i <= k; i++) {
    const idx = Math.round((i * nbH2) / (k + 1));
    out.push(Math.min(nbH2 - 1, Math.max(1, idx)));
  }
  return [...new Set(out)];
}

export function reinsererPhotosAnciennes(
  nouveauHtml: string,
  ancienHtml: string | null | undefined,
  opts: { heroImageUrls?: ReadonlyArray<string | null | undefined> } = {},
): string {
  try {
    if (typeof nouveauHtml !== "string" || !nouveauHtml || !ancienHtml) return nouveauHtml;
    const dejaPresentes = new Set(figuresUnsplashDe(nouveauHtml).map((f) => f.cle));
    // Photos Unsplash du nouveau corps hors `<figure>` comptées aussi (pas de doublon, plafond).
    for (const m of nouveauHtml.matchAll(
      /images\.unsplash\.com\/((?:premium_)?photo-[A-Za-z0-9_-]+)/g,
    )) {
      if (m[1]) dejaPresentes.add(m[1]);
    }
    const heros = new Set(
      (opts.heroImageUrls ?? []).map((u) => photoKeyFromUrl(u)).filter((k): k is string => !!k),
    );
    const budget = MAX_PHOTOS_REPRISES - dejaPresentes.size;
    if (budget < 1) return nouveauHtml;
    const candidates = figuresUnsplashDe(ancienHtml)
      .filter((f) => !dejaPresentes.has(f.cle) && !heros.has(f.cle))
      .slice(0, budget);
    if (candidates.length === 0) return nouveauHtml;

    const offsets: number[] = [];
    const re = /<h2\b/gi;
    let m: RegExpExecArray | null;
    while ((m = re.exec(nouveauHtml)) !== null) offsets.push(m.index);
    const idx = indicesRepartis(offsets.length, candidates.length);
    if (idx.length === 0) return nouveauHtml;

    const inserts = idx.map((i, n) => ({ offset: offsets[i]!, figure: candidates[n]!.figure }));
    let out = nouveauHtml;
    for (const { offset, figure } of inserts.sort((a, b) => b.offset - a.offset)) {
      out = `${out.slice(0, offset)}${figure}${out.slice(offset)}`;
    }
    return out;
  } catch {
    return nouveauHtml;
  }
}
