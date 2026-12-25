/**
 * Rattachement à la page d'un collaborateur quand le visiteur arrive sur `/contact` (interrupteur
 * `equipe.contact_page` éteint) par `?depuis=equipe-<slug>`.
 *
 * Le paramètre vient du navigateur : jamais recopié tel quel. Seule une valeur de la forme exacte
 * `equipe-<slug>` (slug en minuscules, chiffres et tirets, comme partout dans `lib/equipe`) devient
 * la source tracée `equipe-page:<slug>` ; tout le reste garde `/contact`.
 */
import { DEPUIS_REPLI } from "./repli-fiche-regles";

export const SOURCE_CONTACT_DEFAUT = "/contact";

const FORME_DEPUIS = /^equipe-([a-z0-9]+(?:-[a-z0-9]+)*)$/;
const SLUG_MAX = 120;

export function sourceContactDepuis(depuis: unknown): string {
  const valeur = Array.isArray(depuis) ? depuis[0] : depuis;
  if (typeof valeur !== "string") return SOURCE_CONTACT_DEFAUT;
  // Renvoi d'une fiche qui n'est plus servie : source neutre, jamais un rattachement à une personne.
  if (valeur === DEPUIS_REPLI) return DEPUIS_REPLI;
  const m = FORME_DEPUIS.exec(valeur);
  if (!m || m[1]!.length > SLUG_MAX) return SOURCE_CONTACT_DEFAUT;
  return `equipe-page:${m[1]}`;
}
