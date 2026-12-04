// Textes propres aux vues « Accueil » et « Entreprises » en vue administrateur (plan
// ACCES-ESPACE-APPORTEUR, lot 3). Français très simple, un seul endroit.

export const TEXTES_VUES_CONSOLE = {
  /** Dossier pas encore signé : l'équipe ne rejoue pas le parcours en 4 étapes. */
  enCoursPastille: "Dossier en cours",
  enCoursTitre: (prenom: string) => `${prenom} remplit son dossier en ligne`,
  enCoursLigne: "Cet écran ne montre pas les 4 étapes : vous ne pouvez rien remplir ici.",
  resteAFaire: "Ce qu'il reste à compléter :",
  toutEstRempli: "Rien ne manque : le dossier peut être envoyé.",
  /** État d'une pièce, en texte, à la place du bouton de dépôt. */
  pieceAbsente: "Pas encore déposée",
  pieceDeposee: "Déposée",
  pieceVerifiee: "Vérifiée",
  pieceARenvoyer: (motif: string) => `À renvoyer : ${motif}`,
  deposer: (piece: string) => `Déposer ${piece}`,
  /** Boutons de l'espace remplacés par un encart. */
  declarer: "Déclarer une entreprise",
  changerDeCompte: "Changer de compte",
  annulerDemande: "Annuler ma demande",
} as const;
