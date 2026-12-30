/**
 * Espace client entreprise : chemins et noms de cookies (ADR 0086, lot L4).
 *
 * Module PUR, Edge-safe : `src/proxy.ts` l'importe. Aucun import, ni Node, ni Prisma, ni `next/headers`.
 * Hors de `server/qualiopi/` pour la même raison que `server/portail/routes.ts`.
 *
 * Espace en français seulement : tout vit sous `/fr/espace-client`.
 */

export const CHEMIN_ESPACE_CLIENT = "/fr/espace-client";
/** Le lien reçu par e-mail : `/fr/espace-client/acces/<jeton>`. */
export const CHEMIN_ACCES = `${CHEMIN_ESPACE_CLIENT}/acces`;
/** La page « Vous entrez en tant que … ». Elle ne porte jamais le jeton. */
export const CHEMIN_ENTRER = `${CHEMIN_ACCES}/entrer`;
/** Le POST qui consomme le lien. Sous `CHEMIN_ACCES` : c'est là que vit le cookie de pré-entrée. */
export const CHEMIN_VALIDER = `${CHEMIN_ACCES}/valider`;
export const CHEMIN_ACCES_INVALIDE = `${CHEMIN_ESPACE_CLIENT}/acces-invalide`;
/** « À savoir » : ce qu'est cet espace. Session exigée, comme les autres pages. */
export const CHEMIN_A_SAVOIR = `${CHEMIN_ESPACE_CLIENT}/a-savoir`;
export const CHEMIN_DEMANDER = `${CHEMIN_ESPACE_CLIENT}/demander-acces`;
export const CHEMIN_DEMANDER_ENVOI = `${CHEMIN_DEMANDER}/envoi`;
/** POST : quitter cet appareil. */
export const CHEMIN_QUITTER = `${CHEMIN_ESPACE_CLIENT}/quitter`;
/** POST : quitter tous les appareils, pour cette entreprise seulement. */
export const CHEMIN_QUITTER_PARTOUT = `${CHEMIN_QUITTER}/partout`;
/** POST : les quatre gestes du Responsable sur les accès de SON entreprise (L10). Session exigée. */
const CHEMIN_GESTION = `${CHEMIN_ESPACE_CLIENT}/compte/acces`;
export const CHEMIN_INVITER = `${CHEMIN_GESTION}/inviter`;
export const CHEMIN_RENVOYER = `${CHEMIN_GESTION}/renvoyer`;
export const CHEMIN_RETIRER = `${CHEMIN_GESTION}/retirer`;
export const CHEMIN_CONFIRMER = `${CHEMIN_GESTION}/confirmer`;

/** Dix minutes entre le clic sur le lien et le bouton « Entrer ». Valeur : le jeton du lien. */
export const COOKIE_PRE_ENTREE = "__Secure-espace_client_entree";
/** La session. Valeur opaque, distincte du jeton du lien ; seule son empreinte est en base. */
export const COOKIE_SESSION = "__Secure-espace_client_session";

/** Les pages ouvertes sans session. Tout le reste de l'espace en demande une. */
const SANS_SESSION =
  /^\/fr\/espace-client\/(?:acces(?:\/.*)?|acces-invalide|demander-acces(?:\/envoi)?|quitter)\/?$/;

/** Vrai pour l'espace client et tout ce qu'il contient, dans les deux langues. */
export function estEspaceClient(pathname: string): boolean {
  return /^\/(?:fr|en)\/espace-client(?:\/|$)/.test(pathname);
}

/** Vrai si ce chemin exige une session. L'Edge ne juge que la présence du cookie, la page sa validité. */
export function exigeSessionEspaceClient(pathname: string): boolean {
  return /^\/fr\/espace-client(?:\/|$)/.test(pathname) && !SANS_SESSION.test(pathname);
}

/**
 * La réponse d'une pièce n'exécute et n'affiche rien, même ouverte de force dans le navigateur. Posée par le
 * proxy : un en-tête du proxy l'emporte sur celui de la route.
 */
export const CSP_PIECE = "default-src 'none'; sandbox";
export const estPieceEspaceClient = (pathname: string): boolean =>
  /^\/fr\/espace-client\/pieces\//.test(pathname);

/** En-têtes de TOUTE réponse de l'espace client. */
export const ENTETES_ESPACE_CLIENT: Readonly<Record<string, string>> = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow",
};
