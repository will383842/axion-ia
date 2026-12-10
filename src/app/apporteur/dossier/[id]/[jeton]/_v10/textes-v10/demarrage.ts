/** Textes de « Bien démarrer » (écran E-19, lot DS-16). Tous les textes visibles de l'écran vivent ici. */
export const TEXTES_DEMARRAGE = {
  titre: "Bien démarrer",
  titreMot: "Bien",
  titreAccent: "démarrer",
  intro: "Vos outils, à votre rythme. Rien n'est imposé : vous pouvez en laisser de côté.",
  retourAccueil: "Accueil",
  prochaine: "Prochaine étape :",
  ouvrirParcours: "Voir tout le parcours",
  continuer: "Continuer",
  ouOnEstes: "Où en êtes-vous ?",
  fait: "Fait",
  pasEncore: "Pas encore",
  pasPourMoi: "Pas pour moi",
  autoFait: "Cette étape se coche toute seule : elle est faite.",
  autoAFaire: "Cette étape se coche toute seule dès qu'elle est faite.",
  imagesTitre: "Vos images prêtes",
  imagesPretes: "Faites à partir de votre photo, aux bons formats.",
  imagesEteintes:
    "Les images prêtes arrivent bientôt. Vous pouvez déjà suivre les étapes ci-dessus avec votre propre photo.",
  copier: "Copier le texte",
  copie: "Texte copié.",
  texteSelectionnable: "Texte à copier",
  verifie: (mois: string) => `Dernière vérification : ${mois}.`,
  googleQuestion: "Avez-vous une activité à votre nom qui reçoit des clients dans une zone ?",
  googleOui: "Oui",
  googleNon: "Non",
  premiereTitre: "Déclarer ma première entreprise",
  premierePhrase:
    "Quand vous êtes prêt : elle vous est réservée 60 jours. Cette étape ne compte pas dans le parcours.",
  premiereFaite:
    "Une première entreprise est déjà déclarée. Cette étape ne compte pas dans le parcours.",
  premiereBouton: "Déclarer une entreprise",
  cachetTitre: "Votre espace est prêt",
  cachetPhrase: "Vos outils sont en place. Vous pouvez les retrouver à tout moment sur cette page.",
  ranger: "Ranger le parcours",
  termineTitre: "Parcours terminé",
  rouvrir: "Le rouvrir",
  consoleLecture: "Vue en lecture seule : les cases ne se cochent que par la personne.",
  erreurPerte: "Rien n'a été perdu.",
  /** « 4 étapes sur 9 » : l'EXCEPTION limitée à l'anneau (A0-18). 0 et 1 s'écrivent au singulier. */
  etapesSur: (faites: number, total: number) =>
    `${faites} ${faites > 1 ? "étapes" : "étape"} sur ${total}`,
  anneauAria: (faites: number, total: number) =>
    `Bien démarrer : ${faites} ${faites > 1 ? "étapes faites" : "étape faite"} sur ${total}`,
  ouvrirEtape: (titre: string) => `${titre} : ouvrir`,
  etatLigne: { fait: "Fait", deja: "Fait", pas_encore: "Pas encore", pas_pour_moi: "Pas pour moi" },
} as const;
