/**
 * F2 (lot L4) : textes COMMUNS des hubs par type (`/fr/equipe/<hub_slug>`), maquette v8 validée.
 * Le titre, la phrase de tête et les Q/R viennent du type (`team_member_types`, console des types).
 * Règles : « Axion-IA.com » en entier ; jamais « réseau » ; « apporteur » seulement dans le bandeau de
 * recrutement (type `apporteur` seulement) ; aucun prix ; aucune ville nommée.
 */

/** Seul type dont le hub montre le bandeau de recrutement. */
export const TYPE_AVEC_BANDEAU_RECRUTEMENT = "apporteur";

export const HUB_TYPE_BANDEAU_TEXTE = "Vous êtes commercial ou apporteur d’affaires ?";
export const HUB_TYPE_BANDEAU_LIEN = "Rejoindre l’équipe";
export const HUB_TYPE_BANDEAU_HREF = "/fr/devenir-commercial-ia";

export const HUB_TYPE_CARTE_TITRE = "Où sont-ils ?";
export const HUB_TYPE_CARTE_AIDE = "Touchez un point.";
export const HUB_TYPE_PERSONNE_PRES = "Personne près de vous ? Nous vous répondons.";
export const HUB_TYPE_LISTE_TITRE = "Les collaborateurs";
export const HUB_TYPE_FAQ_TITRE = "Vos questions";

/** Bouton principal : « Être mis en relation » pour le hub de mise en relation, sinon générique. */
export function boutonHubType(typeSlug: string): string {
  return typeSlug === TYPE_AVEC_BANDEAU_RECRUTEMENT
    ? "Être mis en relation"
    : "Réserver un appel avec Axion-IA.com";
}

export const HUB_TYPE_APPEL_TITRE = "Parlons de votre besoin";
export const HUB_TYPE_APPEL_TEXTE = "Dites-nous ce que vous cherchez.";
export const HUB_TYPE_ETAPES = ["Vous nous écrivez", "Nous chiffrons", "Nous réalisons"] as const;

/** Compteur visible : « 2 collaborateurs ». */
export function compteHubType(n: number): string {
  return `${n} collaborateur${n > 1 ? "s" : ""}`;
}
