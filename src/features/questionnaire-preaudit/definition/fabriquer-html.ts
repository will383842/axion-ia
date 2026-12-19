/**
 * Définition JSON → page HTML du questionnaire (PR 1a, 2026-12-18) — module PUR.
 *
 * La page produite respecte le contrat de `html.ts` : `const CONFIG = {…\n};` et `schema: 3`
 * (donc `validerHtml` l'accepte et `pagePourClient` y injecte `endpoint`, `client`, `rgpd`),
 * moins de 800 Ko, aucun `</script>` qui s'échappe (le JSON est échappé).
 *
 * Fabriquer un fichier : `pnpm exec tsx scripts/questionnaire/fabriquer-html.ts entree.json sortie.html`.
 */

import { validerHtml } from "../html";
import { MOTEUR_CSS, MOTEUR_JS } from "./moteur";
import { lireDefinition, type Definition } from "./schema";

/** JSON sûr dans un `<script>` : aucun `<`, `>` ni séparateur de ligne Unicode non échappé. */
function jsonSur(valeur: unknown, indentation?: number): string {
  return JSON.stringify(valeur, null, indentation)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(new RegExp("\u2028", "g"), "\\u2028")
    .replace(new RegExp("\u2029", "g"), "\\u2029");
}

const echapperHtml = (s: string): string =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** La page, à partir d'une définition DÉJÀ validée. */
export function pageDepuisDefinition(d: Definition): string {
  // Le tableau de bord `CONFIG` : `schema: 3` en clair (le fichier de Will en fait autant), le
  // reste en JSON. Il se ferme par « \n}; » : c'est ce que `validerHtml` cherche.
  const config =
    "const CONFIG = {\n" +
    "  schema: 3,\n" +
    '  endpoint: "",\n' +
    '  client: "",\n' +
    "  rgpd: {},\n" +
    `  definition: ${jsonSur(d, 2).replace(/\n/g, "\n  ")}\n` +
    "};\n";
  return (
    "<!doctype html>\n" +
    '<html lang="fr">\n<head>\n<meta charset="utf-8">\n' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
    '<meta name="robots" content="noindex, nofollow">\n' +
    `<title>${echapperHtml(d.titre)}</title>\n` +
    `<style>${MOTEUR_CSS}</style>\n</head>\n<body>\n` +
    '<main id="app"></main>\n' +
    "<noscript><p>Ce questionnaire a besoin de JavaScript pour s&rsquo;afficher.</p></noscript>\n" +
    `<script>\n${config}${MOTEUR_JS}</script>\n` +
    "</body>\n</html>\n"
  );
}

export type ResultatFabrication =
  | { readonly ok: true; readonly html: string }
  | { readonly ok: false; readonly erreurs: ReadonlyArray<string> };

/** Un objet JSON (déjà parsé) → la page, ou la liste des fautes de la définition. */
export function fabriquerHtml(brut: unknown): ResultatFabrication {
  const lue = lireDefinition(brut);
  if (!lue.ok) return lue;
  const html = pageDepuisDefinition(lue.definition);
  if (html.includes("</script>", html.indexOf("</script>") + 1)) {
    return {
      ok: false,
      erreurs: ["Un « </script> » s'est glissé dans la page (texte de la définition)."],
    };
  }
  const v = validerHtml(html);
  if (!v.ok) return { ok: false, erreurs: [v.motif] };
  return { ok: true, html };
}

/** Le texte d'un fichier JSON → la page. */
export function fabriquerHtmlDepuisTexte(texte: string): ResultatFabrication {
  let brut: unknown;
  try {
    brut = JSON.parse(texte);
  } catch {
    return { ok: false, erreurs: ["Le fichier d'entrée n'est pas du JSON valide."] };
  }
  return fabriquerHtml(brut);
}
