/**
 * Guides piliers et H1 du modèle, derrière `CONTENU_GUIDES_H1_V1` (issue #4947, PR A).
 * Éteint par défaut : les générateurs rendent alors la même sortie qu'avant, à l'octet près.
 */

import { texteLisible } from "@/lib/seo/gabarits-articles-jsonld";
import { normaliserTitre } from "../quality/outline-validator";

/** Attribut posé sur le `<h2>` de chaque étape d'un guide généré (lu par la page, PR B). */
export const MARQUEUR_ETAPE_GUIDE = 'data-section="etape-guide"';

/** Lu à chaque appel ; seule la valeur exacte `true` allume. */
export function guidesH1V1Allume(): boolean {
  return process.env.CONTENU_GUIDES_H1_V1 === "true";
}

// Un H1 fermé, sans autre `<h1` à l'intérieur : un H1 non fermé n'est donc jamais touché.
const H1_FERME = /<h1\b((?:"[^"]*"|'[^']*'|[^>"'])*)>((?:(?!<h1\b)[\s\S])*?)<\/h1\s*>/gi;

/** Forme comparable d'un titre ; `null` si elle ne peut pas être calculée (entité invalide). */
function formeComparable(html: string): string | null {
  try {
    return normaliserTitre(texteLisible(html));
  } catch {
    return null;
  }
}

/**
 * Traite chaque H1 écrit par le modèle avant l'assainissement (qui ne garderait que son texte nu) :
 * sans texte, le contenu intérieur reste sans titre ; répétant un des `titres` et sans image, le
 * bloc est retiré ; sinon il devient un `<h2>`, attributs et contenu gardés.
 */
export function traiterH1DuModele(
  html: string,
  titres: ReadonlyArray<string | null | undefined>,
): string {
  if (typeof html !== "string") return html;
  const attendus = new Set<string>();
  for (const titre of titres) {
    const forme = typeof titre === "string" ? formeComparable(titre) : null;
    if (forme) attendus.add(forme);
  }
  return html.replace(H1_FERME, (_bloc, attributs: string, contenu: string) => {
    const forme = formeComparable(contenu);
    // Vide : aucun texte lisible (la forme normalisée seule viderait aussi un « ??? »).
    if (forme === "" && texteLisible(contenu) === "") return contenu;
    if (forme && attendus.has(forme) && !/<img\b/i.test(contenu)) return "";
    return `<h2${attributs}>${contenu}</h2>`;
  });
}
