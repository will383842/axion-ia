/** Console « Photos des apporteurs » (lot 6-C1) : libellés. Les codes sont des listes fermées du code. */
import type { MOTIFS_RETRAIT_PHOTO_CONSOLE } from "@/features/apporteurs-reseau/page-equipe-regles";

export const ETATS: Readonly<Record<string, string>> = {
  en_examen: "En cours de vérification",
  refusee: "Refusée à la vérification",
  non_publiee: "Non publiée",
  publiee: "En place",
  precedente: "Remplacée",
  retiree: "Retirée",
};

export const ORIGINES: Readonly<Record<string, string>> = {
  espace: "Déposée depuis l'espace",
  ma_page: "Déposée depuis « Ma page »",
  reprise: "Photo déjà en place avant l'historique",
};

export const MOTIFS_RETRAIT: Readonly<
  Record<(typeof MOTIFS_RETRAIT_PHOTO_CONSOLE)[number], string>
> = {
  contenu_inapproprie: "Contenu inapproprié",
  pas_la_personne: "Ce n'est pas la personne",
  demande_de_la_personne: "Demande de la personne",
  autre: "Autre motif",
};

/** Ligne notée « publiée » que la fiche ne montre plus (retirée ou remplacée par un autre chemin). */
export const PLUS_AFFICHEE = "N'est plus affichée";

export const RAISONS_REFUS: Readonly<Record<string, string>> = {
  plusieurs_visages: "Plusieurs visages",
  aucun_visage: "Aucun visage",
  texte: "Texte sur l'image",
  contenu: "Contenu refusé",
  floue: "Photo floue",
};

export const RAISONS_NON_PUBLICATION: Readonly<Record<string, string>> = {
  vision_eteinte: "Vérification automatique éteinte",
  delai: "Vérification trop longue",
  erreur: "Erreur pendant la vérification",
  budget: "Budget de vérification atteint",
  limite: "Limite du jour atteinte",
  abandon: "Vérification abandonnée",
};

/** Un code inconnu s'affiche tel quel : une valeur neuve ne cache jamais une ligne. */
export function libelle(table: Readonly<Record<string, string>>, code: string): string {
  return table[code] ?? code;
}
