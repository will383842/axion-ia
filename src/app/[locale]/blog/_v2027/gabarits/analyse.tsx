import { preparerCorpsAnalyse } from "@/lib/blog/analyse";
import type { PreparerGabarit2027 } from "./types";

export const FEUILLE_ANALYSE_2027 = "blog-gabarit-analyse";

const ANCRE_SOMMAIRE = "sommaire";
const RE_CITATION = /<blockquote(?![^>]*\bclass=)/g;
const RE_SECTION_LECTURE =
  /(<h2\b[^>]*>\s*Notre lecture\s*<\/h2>(?:(?!<h2\b)[\s\S])*?)<ul>((?:\s*<li>[\s\S]*?<\/li>){3}\s*)<\/ul>/;

/**
 * Gabarit « Analyse » : le texte du générateur n'est jamais réécrit, seulement découpé et
 * habillé (numéros de section, relance, citation `bl-cit`, trio de la lecture `g-trio`).
 */
export const preparerAnalyse2027: PreparerGabarit2027 = ({ html }) => {
  const { avant, apres } = preparerCorpsAnalyse(html, {
    ancreLabel: (titre) => `Lien vers la section « ${titre} »`,
    relanceLibelle: "Dans la suite :",
    retourLibelle: "Revenir au sommaire",
    ancreSommaire: ANCRE_SOMMAIRE,
  });
  const habille = (h: string) =>
    h
      .replace(RE_CITATION, '<blockquote class="bl-cit"')
      .replace(RE_SECTION_LECTURE, (_m, tete: string, items: string) => {
        return `${tete}<ul class="g-trio" role="list" aria-label="Notre lecture en trois points">${items}</ul>`;
      });
  // La coupe tombe avant un titre : aucun trio ne la chevauche, chaque part s'habille seule.
  const blocs: { type: "html"; html: string }[] = [{ type: "html", html: habille(avant) }];
  if (apres !== "") blocs.push({ type: "html", html: habille(apres) });
  return {
    blocs,
    jsonLdEnPlus: [],
    feuille: FEUILLE_ANALYSE_2027,
    ...(apres === "" ? {} : { pointEncart: 1 }),
  };
};
