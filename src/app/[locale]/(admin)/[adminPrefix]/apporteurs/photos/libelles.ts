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

/** Un code inconnu s'affiche tel quel : une valeur neuve ne cache jamais une ligne. */
export function libelle(table: Readonly<Record<string, string>>, code: string): string {
  return table[code] ?? code;
}

/** Retrait possible sur la photo en place ou une photo remplacée (même règle que le circuit). */
export function peutEtreRetiree(etat: string): boolean {
  return etat === "publiee" || etat === "precedente";
}
