/**
 * Illustration d'une rubrique d'articles : données du rôle « article » pour une rubrique donnée.
 * Modèle commun à tous les auteurs : le titre est le libellé de la rubrique (table fermée),
 * l'auteur est l'équipe, jamais une personne. Sans import d'environnement.
 */
import { NOM_MARQUE, LIBELLE_RUBRIQUE, type Rubrique } from "./charte";
import type { DonneesEntree } from "./regles";

export const AUTEUR_ILLUSTRATION = `L'équipe ${NOM_MARQUE}`;

const TITRE_GENERAL = "L'IA expliquée aux dirigeants";

export function donneesIllustrationRubrique(rubrique: Rubrique): DonneesEntree<"article"> {
  const libelle = LIBELLE_RUBRIQUE[rubrique];
  return {
    titre: libelle ? `${libelle} : le blog` : TITRE_GENERAL,
    // Charte § 10 : un mot coloré et souligné dans le titre.
    accent: libelle ? "blog" : "IA",
    rubrique,
    auteur: AUTEUR_ILLUSTRATION,
  };
}
