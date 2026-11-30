/**
 * Libellé lisible d'un gabarit d'e-mail apporteur — module PUR (ni Prisma, ni session).
 *
 * Sorti de `./requetes-console` le 2026-11-04, pour la même raison que les libellés de statut
 * l'avaient été de `admin-emails/query` : le composant qui affiche l'historique d'une fiche
 * n'a pas à importer un module qui ouvre la base. Il n'en veut qu'une fonction de texte —
 * et l'importer de là rendait son rendu dépendant de ce que la page avait bien voulu mocker.
 */

/**
 * Libellé lisible d'un gabarit quand la copie du journal (donc l'objet réel) est absente :
 * « apporteur-lien-espace » → « Lien espace ». Le préfixe « apporteur- » est retiré, les tirets
 * deviennent des espaces, la première lettre passe en capitale. Jamais le nom technique brut.
 */
export function libelleGabaritApporteur(template: string): string {
  const sans = template
    .replace(/^apporteur-/, "")
    .replace(/[-_]+/g, " ")
    .trim();
  if (!sans) return "E-mail";
  return sans.charAt(0).toUpperCase() + sans.slice(1);
}
