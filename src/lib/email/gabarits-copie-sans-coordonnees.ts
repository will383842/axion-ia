/**
 * Gabarits qui parlent d'UNE AUTRE personne que leur destinataire (E4a : « Une entreprise a écrit depuis votre page »,
 * adressé au collaborateur). Le contenu ne porte plus ses coordonnées ; l'ensemble reste une garde si un gabarit en reçoit. L'effacement
 * d'une copie se fait par l'adresse du DESTINATAIRE (`eraseEmailTracesForEmail`) : la personne
 * dont les coordonnées sont dans le message ne pourrait jamais les faire effacer. La copie
 * garde donc l'objet, jamais le contenu. Module pur, partagé par le worker (qui doit transmettre
 * le gabarit à la copie) et par `copie-envoi`.
 */
export const GABARITS_COPIE_SANS_COORDONNEES: ReadonlySet<string> = new Set([
  "apporteur-demande-via-page",
  // Copie interne d'une demande : l'objet est gardé, le contenu reste dans la demande.
  "alerte-demande-client",
]);
