/**
 * Gabarits dont le contenu transmet les coordonnées d'UNE AUTRE personne que leur destinataire
 * (E4a : « Une entreprise a écrit depuis votre page », adressé au collaborateur). L'effacement
 * d'une copie se fait par l'adresse du DESTINATAIRE (`eraseEmailTracesForEmail`) : la personne
 * dont les coordonnées sont dans le message ne pourrait jamais les faire effacer. La copie
 * garde donc l'objet, jamais le contenu. Module pur, partagé par le worker (qui doit transmettre
 * le gabarit à la copie) et par `copie-envoi`.
 */
export const GABARITS_COPIE_SANS_COORDONNEES: ReadonlySet<string> = new Set([
  "apporteur-demande-via-page",
]);
