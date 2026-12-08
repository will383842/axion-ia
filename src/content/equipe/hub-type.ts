/**
 * F2 (lot L4) : textes COMMUNS des hubs par type (`/fr/equipe/<hub_slug>`), maquette v10b validée (08/12/2026).
 * Le titre, la phrase de tête et les Q/R viennent du type (`team_member_types`, console des types) ; le reste
 * de la page est celui du hub `/fr/equipe` (`./hub`).
 * Règles : « Axion-IA.com » en entier ; « réseau » seulement dans le lien « Rejoindre le réseau » (décision n° 43) ;
 * jamais « apporteur » ni « indépendant » ; aucun prix ; aucune ville nommée.
 */

export const HUB_TYPE_CARTE_TITRE = "Où sont les collaborateurs d’Axion-IA.com";
export const HUB_TYPE_LISTE_TITRE = "Les collaborateurs";
export const HUB_TYPE_FAQ_TITRE = "Vos questions";
export const HUB_TYPE_APPEL_BOUTON = "Réserver un appel avec Axion-IA.com";
export const HUB_TYPE_CARTE_BOUTON = "Trouver un collaborateur près de chez moi";
export const HUB_TYPE_PERSONNE_PRES = "Personne près de chez vous ?";

export const HUB_TYPE_REJOINDRE_TITRE = "Rejoindre l’équipe d’Axion-IA.com";
export const HUB_TYPE_REJOINDRE_TEXTE =
  "Vous connaissez des dirigeants de TPE ou de PME que l’IA pourrait aider ? Vous faites les présentations ; Axion-IA.com établit le devis et réalise la mission.";
/** Décision n° 43 : seul endroit où « réseau » paraît côté clients. */
export const HUB_TYPE_REJOINDRE_LIEN = "Rejoindre le réseau";
export const HUB_TYPE_REJOINDRE_HREF = "/fr/devenir-commercial-ia";
export const HUB_TYPE_ETAPES = [
  "Vous faites les présentations",
  "Axion-IA.com établit le devis",
  "Axion-IA.com réalise la mission",
] as const;

/** Compteur visible : « 2 collaborateurs ». */
export function compteHubType(n: number): string {
  return `${n} collaborateur${n > 1 ? "s" : ""}`;
}

/** Pastille ronde du bloc « Rejoindre » (décor, masquée aux lecteurs d'écran) : les deux temps de la mission. */
export const HUB_STICKER_REJOINDRE = "Vous présentez, Axion-IA.com réalise";
