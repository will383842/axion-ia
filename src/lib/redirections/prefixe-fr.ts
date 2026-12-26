/**
 * `/fr/fr/…` et `/FR/…` → `/fr/…`, en UNE seule redirection jusqu'à la destination finale.
 *
 * Module pur, lu par `src/proxy.ts`. La destination est d'abord nettoyée, puis passée dans les
 * règles PERMANENTES de `next.config` : sans cela le visiteur ferait un second saut. Les règles
 * temporaires (réversibles) ne sont jamais absorbées dans une 301, que le navigateur mémorise.
 */
import { getPathMatch } from "next/dist/shared/lib/router/utils/path-match";
import { reglesDeRedirection } from "./regles-next";

/** `/fr/...` nettoyé, ou `null` si le début de l'adresse est déjà correct (ou n'est pas FR). */
export function cheminSansPrefixeFrDouble(pathname: string): string | null {
  const segments = pathname.split("/");
  let fin = 1;
  while (segments[fin]?.toLowerCase() === "fr") fin += 1;
  if (fin === 1 || (fin === 2 && segments[1] === "fr")) return null;
  return ["", "fr", ...segments.slice(fin)].join("/");
}

type Correspondance = (chemin: string) => string | null;
let regles: Correspondance[] | null = null;

/** Règles compilées à la première demande concernée, jamais sur les autres visites. */
function compiler(): Correspondance[] {
  return reglesDeRedirection([])
    .filter((r) => !r.has && !r.missing && (r.permanent === true || r.statusCode === 301))
    .map((r) => {
      const correspond = getPathMatch(r.source, { removeUnnamedParams: true, strict: true });
      return (chemin: string) => {
        const params = correspond(chemin);
        if (params === false) return null;
        const cible = r.destination.replace(/:(\w+)[*+]?/g, (_tout, nom: string) => {
          const valeur: unknown = (params as Record<string, unknown>)[nom];
          return Array.isArray(valeur) ? valeur.join("/") : String(valeur ?? "");
        });
        // Paramètre vide en fin de chemin : pas de barre finale, sinon second saut.
        return cible.replace(/(?<=[^?#]+)\/(?=$|[?#])/, "");
      };
    });
}

/** Destination de `next.config` pour ce chemin (première règle gagnante), ou `null`. */
export function cibleDesReglesPermanentes(chemin: string): string | null {
  regles ??= compiler();
  for (const regle of regles) {
    const cible = regle(chemin);
    if (cible !== null) return cible;
  }
  return null;
}
