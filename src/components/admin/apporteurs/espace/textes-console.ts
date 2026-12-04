// Textes de la route console « Voir son espace » (lot 6).
export const EcranInvalideTexte = {
  titreFerme: "Cet espace est fermé",
  ligneFerme: (prenom: string) =>
    `${prenom || "L'apporteur"} ne peut plus ouvrir son espace : son lien mène à une page neutre. Rien n'est affiché ici, rien n'est supprimé : tout reste lisible dans la fiche.`,
  /** Ce que voit l'apporteur quand sa page est neutre (aide). */
  titreNeutre: "Page neutre",
  ligneNeutre:
    "Pour l'apporteur, cette page s'affiche comme une page neutre : le lien n'est plus valide.",
} as const;

export const MOTIF_REFUS_ESPACE = "Réservé aux personnes qui voient les données des apporteurs.";
