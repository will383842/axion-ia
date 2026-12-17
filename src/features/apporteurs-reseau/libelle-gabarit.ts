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
const LIBELLES_CONNUS: Readonly<Record<string, string>> = {
  "apporteur-kbis-a-deposer": "Kbis à déposer",
  "apporteur-demande-via-page": "Demande reçue par sa page",
  "apporteur-demande-garde": "Demande gardée (rappel ou reprise)",
  "apporteur-challenge-annonce": "Annonce d'une prime exceptionnelle",
  "apporteur-declaration-accuse": "Accusé de déclaration",
  "apporteur-reservation-j10": "Point sur la réservation (10 jours)",
  "apporteur-reservation-terminee": "Réservation terminée",
};

/** Préfixes de jobId des envois partis sans geste humain (Kbis automatique, lot 39). */
const PREFIXES_JOB_AUTOMATIQUE = [
  "apporteur-kbis-",
  "apporteur-challenge-annonce-",
  "apporteur-declaration-accuse-",
  "apporteur-reservation-j10-",
  "apporteur-reservation-terminee-",
] as const;

/** Vrai quand le jobId porte le préfixe d'un envoi automatique. */
export function estEnvoiAutomatique(jobId: string | null | undefined): boolean {
  return !!jobId && PREFIXES_JOB_AUTOMATIQUE.some((p) => jobId.startsWith(p));
}

export function libelleGabaritApporteur(template: string): string {
  const connu = LIBELLES_CONNUS[template];
  if (connu) return connu;
  const sans = template
    .replace(/^apporteur-/, "")
    .replace(/[-_]+/g, " ")
    .trim();
  if (!sans) return "E-mail";
  return sans.charAt(0).toUpperCase() + sans.slice(1);
}
