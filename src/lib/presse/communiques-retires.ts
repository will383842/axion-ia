/**
 * Communiqués RETIRÉS (décision du 16/12 ; « aucun 404 », décision de Will) — module PUR, sans import Node :
 * il sert à `proxy.ts` (Edge), aux pages, au plan du site et aux listes.
 *
 * Un communiqué retiré ne répond jamais 404 : redirection permanente vers la salle de presse de la MÊME langue,
 * quel que soit l'interrupteur `presse-communique` (ancienne ou nouvelle version). Une adresse qui n'a jamais
 * existé reste en 404.
 */

/** Slugs connus, retirés : « méthode en quatre étapes » et « souveraineté UE ». */
export const SLUGS_RETIRES: ReadonlySet<string> = new Set([
  "methode-axionia-quatre-etapes",
  "souverainete-ue-hebergement-axionia",
]);

/** Formes interdites : un communiqué dont le texte en porte une est écarté, quel que soit son slug. */
const FORMES_RETIREES = /diagnostic\s+ia|45\s?min|hetzner/i;

export function communiqueRetire(c: {
  slug: string;
  title: string;
  dek: string;
  body: string;
}): boolean {
  return SLUGS_RETIRES.has(c.slug) || FORMES_RETIREES.test(`${c.title} ${c.dek} ${c.body}`);
}

/** Salle de presse de la langue : `/fr/presse`, `/en/press`. */
export function cheminSallePresse(locale: string): string {
  return locale === "en" ? "/en/press" : "/fr/presse";
}

/**
 * `/fr/presse/<slug retiré>` ou `/en/press/<slug retiré>` (slash final toléré) → salle de presse de la même langue.
 * Tout autre chemin, y compris un slug inconnu : `null` (la page répond alors 404 si l'adresse n'existe pas).
 */
export function redirectionCommuniqueRetire(pathname: string): string | null {
  const m = /^\/(fr\/presse|en\/press)\/([^/]+)\/?$/.exec(pathname);
  const [, langue, brut] = m ?? [];
  if (!langue || !brut) return null;
  let slug: string;
  try {
    slug = decodeURIComponent(brut);
  } catch {
    return null;
  }
  if (!SLUGS_RETIRES.has(slug)) return null;
  return langue.startsWith("en") ? "/en/press" : "/fr/presse";
}
