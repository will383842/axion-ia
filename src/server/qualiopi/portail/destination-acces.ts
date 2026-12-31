/**
 * Destination après un lien d'accès au portail stagiaire (REFONTE-517).
 *
 * `/portail/acces/{token}?vers=documents` ouvre « Mes documents ». Table FERMÉE de
 * valeurs nommées : la valeur reçue sert de clé de lecture, elle n'est jamais
 * recopiée dans la redirection. Tout le reste retombe sur l'accueil de l'espace.
 */

export const PARAMETRE_DESTINATION = "vers";

const ACCUEIL = "/portail/mon-espace";

// Une `Map` et non un objet : `?vers=toString` ne doit rien lire du prototype.
const DESTINATIONS = new Map([["documents", "/portail/mon-espace/documents"]]);

export type DestinationAcces = "documents";

/** Chemin (sans langue) où conduire le stagiaire une fois son jeton accepté. */
export function cheminApresAcces(parametres: URLSearchParams): string {
  const valeurs = parametres.getAll(PARAMETRE_DESTINATION);
  // Paramètre absent ou répété : aucune destination n'est devinée.
  if (valeurs.length !== 1) return ACCUEIL;
  return DESTINATIONS.get(valeurs[0] ?? "") ?? ACCUEIL;
}

/**
 * Ajoute la destination à un lien d'accès personnel. Le lien de repli (sans
 * jeton, quand l'accès n'a pas pu être créé) est rendu tel quel.
 */
export function lienAccesVers(lien: string, destination: DestinationAcces): string {
  if (!URL.canParse(lien)) return lien;
  const url = new URL(lien);
  if (!url.pathname.includes("/portail/acces/")) return lien;
  url.searchParams.set(PARAMETRE_DESTINATION, destination);
  return url.toString();
}
