/**
 * Liste FERMÉE des critères de la porte dont l'ÉCHEC est de la FORME : noté, jamais bloquant (C50).
 * Source unique, lue par `decision-unique.ts` ET par le contrat de la chaîne (`chaine/contrat-porte.ts`).
 * Tout critère absent de cette liste est du FOND par défaut. B11 n'y figure pas : la décision unique le
 * découpe cause par cause (les causes légères sont notées, les autres sont du fond).
 *  - B05 intention : cannibalisation, se corrige par la fiche d'intention. Exception : « sujet déjà
 *    couvert » retient la publication SANS humain (`point-final.ts`) ;
 *  - B07 apport original (décision du 21/12 : forme) ;
 *  - B08 réponse directe en tête, B11a un seul H1, B11b pas de saut de titre, B11c réponse sous le H1 ;
 *  - B10 (non branché), B13 maillage interne sortant.
 * B06 (doublon sémantique) reste du FOND : une page quasi identique à une autre n'est pas de la forme.
 * Module PUR, sans import.
 */
export const CRITERES_FORME_NON_BLOQUANTS: ReadonlySet<string> = new Set([
  "B05",
  "B07",
  "B08",
  "B10",
  "B11a",
  "B11b",
  "B11c",
  "B13",
]);

/**
 * Critères qui dépendent d'une SOURCE réelle (intention, voisins sémantiques, liens testés). Source
 * indisponible = « non évalué » : noté, jamais bloquant (une panne de source n'est pas un défaut du
 * texte). Une ERREUR du contrôle lui-même, ou un échec réel (B06 : doublon trouvé), reste du fond.
 * Exception : sans relecture humaine, B06 « non évalué » retient la publication, sauf si le contrôle
 * de doublon de sujet, rejoué, ne trouve rien (`point-final.ts`).
 */
export const CRITERES_SOURCE_INDISPONIBLE_NOTEE: ReadonlySet<string> = new Set([
  "B05",
  "B06",
  "B13",
]);
