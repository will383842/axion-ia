/**
 * Rattachement à la page d'un collaborateur quand le visiteur arrive sur `/contact` (interrupteur
 * `equipe.contact_page` éteint) par `?depuis=equipe-<slug>`.
 *
 * Le paramètre vient du navigateur : jamais recopié tel quel. Seule une valeur de la forme exacte
 * `equipe-<slug>` (slug en minuscules, chiffres et tirets, comme partout dans `lib/equipe`) devient
 * la source tracée `equipe-page:<slug>` ; tout le reste garde `/contact`.
 */
export const SOURCE_CONTACT_DEFAUT = "/contact";

const FORME_DEPUIS = /^equipe-([a-z0-9]+(?:-[a-z0-9]+)*)$/;
const SLUG_MAX = 120;

export function sourceContactDepuis(depuis: unknown): string {
  const valeur = Array.isArray(depuis) ? depuis[0] : depuis;
  if (typeof valeur !== "string") return SOURCE_CONTACT_DEFAUT;
  const m = FORME_DEPUIS.exec(valeur);
  if (!m || m[1]!.length > SLUG_MAX) return SOURCE_CONTACT_DEFAUT;
  // Les liens d'e-mail portent `equipe-<slug>-email` (`depuisEmailEquipe`) : le suffixe n'est pas un morceau du slug.
  const slug =
    m[1]!.length > "-email".length && m[1]!.endsWith("-email") ? m[1]!.slice(0, -6) : m[1]!;
  return `equipe-page:${slug}`;
}
