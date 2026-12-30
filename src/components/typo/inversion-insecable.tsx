import { Fragment, type ReactNode } from "react";

/**
 * « coûte-t-il », « a-t-on » : jamais coupé en fin de ligne après un trait d'union. À l'affichage
 * seulement : chaque groupe est posé dans un `<span>` insécable, le texte reste identique caractère
 * pour caractère (données structurées, ancres et recherche ne changent pas).
 */
const INVERSION = /([\p{L}\p{M}’']+-t-(?:il|elle|on)s?(?![\p{L}\p{N}-]))/giu;

/** Sans inversion, la chaîne est rendue telle quelle. Sinon UN seul élément (parents `flex`/`grid`). */
export function inversionInsecable(texte: string): ReactNode {
  const morceaux = texte.split(INVERSION);
  if (morceaux.length === 1) return texte;
  return (
    <span>
      {morceaux.map((m, i) =>
        i % 2 ? (
          <span key={i} className="whitespace-nowrap">
            {m}
          </span>
        ) : (
          <Fragment key={i}>{m}</Fragment>
        ),
      )}
    </span>
  );
}

/** Même règle dans le HTML d'un corps : le texte des titres `h2` à `h6`, jamais les balises. */
export function inversionInsecableHtml(html: string): string {
  return html.replace(
    /(<h([2-6])\b[^>]*>)([\s\S]*?)(<\/h\2>)/gi,
    (_tout, ouvre: string, _niveau: string, dedans: string, ferme: string) =>
      ouvre +
      dedans
        .split(/(<[^>]*>)/)
        .map((m, i) =>
          i % 2 ? m : m.replace(INVERSION, '<span class="whitespace-nowrap">$1</span>'),
        )
        .join("") +
      ferme,
  );
}
