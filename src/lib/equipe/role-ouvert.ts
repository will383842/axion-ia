/**
 * Rôles OUVERTS de la carte : tout type de collaborateur créé en console (`team_member_types`) dont le slug n'est pas
 * l'une des catégories du code apparaît sur la carte avec SA couleur et SA forme (jeton et forme de la ligne) et son
 * entrée de légende. Aucune migration : `TeamMember.category` est une chaîne libre et `team_member_types` porte déjà
 * `jeton_couleur` et `forme`. Module pur (aucune base, aucun React).
 */
import type { RoleOuvertCarte } from "./types";
import { JETONS_TYPE, type TypeCollaborateur } from "./types-collaborateur";

/** Slugs de base déjà rendus par les cinq rôles du code (`autres` prend le rôle partenaire). */
export const SLUGS_ROLES_DU_CODE: ReadonlyArray<string> = [
  "direction",
  "apporteur",
  "developpeur",
  "specialiste_ia",
  "partenaire",
  "autres",
];

export type RoleOuvert = RoleOuvertCarte;

/**
 * Libellé public fixe (singulier) d'un rôle ouvert. `libelleInterne` est un libellé de CONSOLE : il ne part jamais au
 * navigateur ni dans un `aria-label`. Le pluriel vient de `libellePublic`, déjà publié par la page du hub du type.
 */
export const LIBELLE_PUBLIC_ROLE_OUVERT = "Collaborateur";

/** Type actif hors des catégories du code → rôle ouvert, par slug. */
export function rolesOuverts(types: ReadonlyArray<TypeCollaborateur>): Map<string, RoleOuvert> {
  const out = new Map<string, RoleOuvert>();
  for (const t of types) {
    if (!t.actif || SLUGS_ROLES_DU_CODE.includes(t.slug)) continue;
    out.set(t.slug, {
      slug: t.slug,
      libelle: LIBELLE_PUBLIC_ROLE_OUVERT,
      libellePluriel: t.libellePublic,
      jeton: t.jetonCouleur,
      forme: t.forme,
    });
  }
  return out;
}

/** Couleur CSS d'un rôle ouvert : toujours un jeton de la charte, jamais un hex. */
export const couleurRoleOuvert = (r: Pick<RoleOuvert, "jeton">): string =>
  (JETONS_TYPE as ReadonlyArray<string>).includes(r.jeton)
    ? `var(--color-${r.jeton})`
    : "var(--color-mocha)";
