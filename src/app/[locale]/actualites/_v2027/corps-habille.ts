// Habillage du corps d'une actualité ou d'un guide. Fonctions pures : le texte n'est jamais réécrit,
// il est seulement déplacé (« En bref »), entouré (sections clés) ou découpé entre les titres.
import { morceauxDuCorps, type SegmentCorps } from "@/lib/partenaires/placement";

const INTITULE_BREF = String.raw`<(p|h[2-6])\b[^>]*>\s*(?:<(?:strong|b)>\s*)?En bref(?:(?:\s|&nbsp;)*:)?\s*(?:<\/(?:strong|b)>\s*)?<\/\1>`;
/** Encadré sans encadré imbriqué. */
const ASIDE = /<aside\b([^>]*)>((?:(?!<aside\b)[\s\S])*?)<\/aside>/gi;
const LIBELLE = /^\s*<p\b[^>]*\bcallout-label\b[^>]*>[\s\S]*?<\/p>/i;

/** Fin (exclue) de la liste ouverte à `debut`, listes imbriquées comprises ; -1 si elle n'est pas fermée. */
function finDeListe(html: string, debut: number): number {
  const balises = /<(\/?)ul\b[^>]*>/gi;
  balises.lastIndex = debut;
  let profondeur = 0;
  for (let m = balises.exec(html); m; m = balises.exec(html)) {
    profondeur += m[1] ? -1 : 1;
    if (profondeur === 0) return balises.lastIndex;
  }
  return -1;
}

const retirer = (html: string, de: number, a: number): string => html.slice(0, de) + html.slice(a);

/**
 * Sort le premier « En bref » du corps : encadré des actualités récentes (`aside … ax-bref`), sinon
 * paragraphe ou petit titre « En bref » suivi d'une liste. `bloc` : son contenu, sans l'intitulé ;
 * `null` : rien trouvé, le HTML est rendu tel quel.
 */
export function extraireEnBref(html: string): { bloc: string | null; html: string } {
  for (const m of html.matchAll(ASIDE)) {
    const interieur = m[2] ?? "";
    const titre = new RegExp(`^\\s*${INTITULE_BREF}`, "i").exec(interieur);
    const bloc = titre
      ? interieur.slice(titre[0].length)
      : /\bax-bref\b/.test(m[1] ?? "")
        ? interieur.replace(LIBELLE, "")
        : null;
    if (bloc === null || bloc.trim() === "") continue;
    return { bloc: bloc.trim(), html: retirer(html, m.index, m.index + m[0].length) };
  }
  const m = new RegExp(`${INTITULE_BREF}\\s*(?=<ul\\b)`, "i").exec(html);
  if (!m) return { bloc: null, html };
  const debut = m.index + m[0].length;
  const fin = finDeListe(html, debut);
  if (fin < 0) return { bloc: null, html };
  return { bloc: html.slice(debut, fin), html: retirer(html, m.index, fin) };
}

const TITRE_CLE =
  /^(?:\d+\s*[.)]\s*)?(?:ce que (?:ca|cela) change pour (?:vous|votre organisation)|notre recommandation)\b/;

function titreNormalise(html: string): string {
  const h2 = /<h2\b[^>]*>([\s\S]*?)<\/h2>/i.exec(html)?.[1] ?? "";
  return h2
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/** Entoure, sur place, les sections « Ce que ça change pour vous » et « Notre recommandation ». */
export function marquerSectionsCles(html: string): string {
  return morceauxDuCorps(html)
    .map((m) =>
      m.type !== "flux" && TITRE_CLE.test(titreNormalise(m.html))
        ? `<section class="ac-cle">${m.html}</section>`
        : m.html,
    )
    .join("");
}

const BLOC_SOURCES = /^\s*<(?:section|nav|aside)\b[^>]*\bid=["']sources/i;

/**
 * Découpe le corps entre ses titres de premier niveau. Le premier segment est toujours l'introduction
 * (vide au besoin) ; `titre` : le segment est une section (le bloc « Sources » n'en est pas une).
 */
export function segmenter(html: string): SegmentCorps[] {
  const segments = morceauxDuCorps(html).map((m) => ({
    html: m.html,
    titre: m.type !== "flux" && !BLOC_SOURCES.test(m.html),
    coupable: true,
  }));
  if (segments.length === 0 || segments[0]!.titre) {
    segments.unshift({ html: "", titre: false, coupable: true });
  }
  return segments;
}

/**
 * Places des encarts d'action : indices des segments APRÈS lesquels les poser. À partir de 4 sections,
 * un encart avant la 3e ; `deux` : un second avant la 5e à partir de 6 sections. Une place déjà prise
 * (`pris`) est décalée d'une section, sinon abandonnée : deux encarts ne se suivent jamais.
 */
export function placesAction(
  segments: ReadonlyArray<SegmentCorps>,
  options: { deux?: boolean; pris?: ReadonlyArray<number | null> } = {},
): number[] {
  const titres = segments.flatMap((s, i) => (i > 0 && s.titre ? [i] : []));
  if (titres.length < 4) return [];
  const rangs = options.deux && titres.length >= 6 ? [2, 4] : [2];
  const places: number[] = [];
  for (const rang of rangs) {
    const place = [rang, rang + 1]
      .filter((r) => r < titres.length)
      .map((r) => titres[r]! - 1)
      .find((i) => !options.pris?.includes(i) && !places.includes(i));
    if (place !== undefined) places.push(place);
  }
  return places;
}
