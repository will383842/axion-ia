/**
 * Aides pures (aucune entrée-sortie) des rôles à outils + schéma (C34, deux appels).
 *
 * Une réponse à `web_search` / `web_fetch` porte toujours des citations, incompatibles avec
 * `output_config.format` (HTTP 400). Un rôle à outils fait donc un APPEL 1 (outils, sans format) puis,
 * seulement si son texte n'est pas déjà un JSON valide, un APPEL 2 (format, sans outil). Ce module
 * porte ce que le CODE garantit sur la sortie de l'appel 2 : aucune source qui ne vienne de l'appel 1,
 * et des valeurs d'enum ramenées à la casse attendue.
 */

/** Forme de comparaison d'une URL : sans fragment « # » ni barre oblique finale. */
export function normaliserUrl(url: string): string {
  return url.trim().replace(/#.*$/, "").replace(/\/+$/, "");
}

/** Paramètres de suivi : ils ne changent jamais la page servie. */
const PARAMETRE_DE_SUIVI = /^(?:utm_\w+|gclid|fbclid|msclkid|xtor|mc_cid|mc_eid)$/i;

/**
 * Clé de comparaison de deux adresses d'une MÊME page : protocole, « www. », casse de l'hôte, fragment,
 * barre finale et paramètres de suivi ignorés. Tout autre paramètre (« ?page=2 ») distingue les pages.
 */
export function cleUrl(url: string): string {
  try {
    const u = new URL(url.trim());
    const parametres = [...u.searchParams.entries()];
    const gardes = parametres.filter(([nom]) => !PARAMETRE_DE_SUIVI.test(nom));
    if (gardes.length !== parametres.length) u.search = new URLSearchParams(gardes).toString();
    return `${u.host.replace(/^www\./, "")}${u.pathname.replace(/\/+$/, "")}${u.search}`;
  } catch {
    return normaliserUrl(url);
  }
}

/**
 * Ramène les valeurs d'enum à la valeur du schéma qui n'en diffère que par la casse (« Haute » →
 * « haute »). Aucune équivalence unique : valeur inchangée, zod la refusera. Rend une copie.
 */
export function normaliserEnums(valeur: unknown, schema: unknown): unknown {
  if (schema === null || typeof schema !== "object") return valeur;
  const s = schema as Record<string, unknown>;
  if (typeof valeur === "string") {
    const enumeration = s["enum"];
    if (Array.isArray(enumeration) && !enumeration.includes(valeur)) {
      const meme = enumeration.filter(
        (e): e is string =>
          typeof e === "string" && e.toLowerCase() === valeur.trim().toLowerCase(),
      );
      if (meme.length === 1) return meme[0];
    }
    const options = s["anyOf"];
    if (Array.isArray(options)) {
      for (const o of options) {
        const r = normaliserEnums(valeur, o);
        if (r !== valeur) return r;
      }
    }
    return valeur;
  }
  if (Array.isArray(valeur)) {
    const items = s["items"];
    return valeur.map((v) => normaliserEnums(v, items));
  }
  if (valeur !== null && typeof valeur === "object") {
    const proprietes = (s["properties"] ?? {}) as Record<string, unknown>;
    const sortie: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(valeur as Record<string, unknown>)) {
      sortie[k] = normaliserEnums(v, proprietes[k]);
    }
    return sortie;
  }
  return valeur;
}

export interface SourcesRetirees {
  readonly valeur: unknown;
  readonly retirees: number;
  /** Éléments de tableau retirés en entier (leur `url` hors liste), pour que le rôle les écarte avec un motif. */
  readonly elementsRetires: ReadonlyArray<Record<string, unknown>>;
}

/**
 * Retire de la valeur toute source dont l'URL n'a PAS été renvoyée par l'appel 1 :
 *  - un élément de tableau portant `url` (fait, page lue) est retiré en entier : un fait qui n'a plus
 *    de source disparaît, et la chaîne n'en garde aucun sans source ;
 *  - un champ `sourceUrl` hors liste est mis à `null` (la lecture existante traite l'absence de source).
 * Comparaison par `cleUrl` : `autorisees` porte ces clés. Rend une copie.
 */
export function retirerSourcesNonRenvoyees(
  valeur: unknown,
  autorisees: ReadonlySet<string>,
): SourcesRetirees {
  let retirees = 0;
  const elementsRetires: Array<Record<string, unknown>> = [];
  const admise = (u: unknown): boolean => typeof u !== "string" || autorisees.has(cleUrl(u));
  const parcourir = (v: unknown): unknown => {
    if (Array.isArray(v)) {
      const gardes: unknown[] = [];
      for (const x of v) {
        if (
          x !== null &&
          typeof x === "object" &&
          !Array.isArray(x) &&
          !admise((x as Record<string, unknown>)["url"])
        ) {
          retirees++;
          elementsRetires.push(x as Record<string, unknown>);
          continue;
        }
        gardes.push(parcourir(x));
      }
      return gardes;
    }
    if (v !== null && typeof v === "object") {
      const sortie: Record<string, unknown> = {};
      for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
        if (k === "sourceUrl" && !admise(x)) {
          retirees++;
          sortie[k] = null;
        } else sortie[k] = parcourir(x);
      }
      return sortie;
    }
    return v;
  };
  return { valeur: parcourir(valeur), retirees, elementsRetires };
}
