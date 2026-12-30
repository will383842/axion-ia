import { MENTION_COLLABORATEUR, MENTION_COLLABORATRICE } from "./textes-communs/statut";

/**
 * Cartes de visite — les textes imprimés. Une seule source : aucune formule de pression, aucun « ! »,
 * aucune somme, aucun lieu. « Axion-IA.com » s'écrit toujours en entier.
 */
export const LIBELLES_CARTE = {
  marque: "Axion-IA.com",
  phrase: "Transformez votre entreprise par l’IA",
  /** Décision de Will (11/12/2026, règle de fer) : jamais « apporteur d'affaires », « indépendant » ni « freelance ». */
  mentionM: MENTION_COLLABORATEUR,
  mentionF: MENTION_COLLABORATRICE,
  titrePdf: "Carte de visite Axion-IA.com",
  auteurPdf: "Axion-IA.com",
} as const;

/**
 * Pastille sous le QR. Le QR mène à la page de la personne OU à l'accueil : le libellé dit la même chose.
 * Décision de Will (08/12/2026) : « Ma page web » si la fiche est publiée au moment de la génération,
 * sinon « Axion-IA.com ».
 */
export const LIBELLE_QR = {
  enLigne: "Ma page web",
  horsLigne: "Axion-IA.com",
} as const;

export const NOMS_FICHIERS_CARTE = {
  recto: "carte-visite-axion-ia-com-recto.pdf",
  verso: "carte-visite-axion-ia-com-verso.pdf",
  complet: "carte-visite-axion-ia-com-recto-verso.pdf",
} as const;
