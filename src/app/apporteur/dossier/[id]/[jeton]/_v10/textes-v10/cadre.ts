/** Textes du cadre V10 de l'espace (E-01). Tous les textes visibles du cadre vivent ici. */
export const TEXTES_CADRE = {
  aller: "Aller au contenu",
  marque: "Axion-IA.com",
  menu: "Navigation de l'espace",
  groupeTravail: "Mon travail",
  groupeRessources: "Mes ressources",
  declarer: "Déclarer une entreprise",
  /** L'annuaire ouvert à la personne : l'entrée du menu, juste sous « Accueil ». */
  trouver: "Trouver des entreprises",
  /** « avec Axion-IA.com depuis mars 2026 » : le mois et l'année viennent de la contresignature. */
  depuis: (moisAnnee: string) => `avec Axion-IA.com depuis ${moisAnnee}`,
  aide: "Aide",
  /** Les noms que les e-mails citent déjà : le nouvel espace s'aligne sur eux. */
  mesDocuments: "Mes documents",
  maPhoto: "Ma photo : la changer",
  challenge: "Challenge",
  outils: "Mes réseaux et outils",
  photo: "Ma photo",
  autresPages: "Autres pages de l'espace",
  /** Barre du bas (téléphone) : un mot chacune (P0-3). « Trouver » : annuaire ouvert seulement. */
  barre: {
    accueil: "Accueil",
    trouver: "Trouver",
    journee: "Journée",
    entreprises: "Entreprises",
    commissions: "Commissions",
    /** À la place de « Commissions » quand « Trouver » est là : cinq mots tiennent sur une rangée. */
    gains: "Gains",
    gainsNom: "Gains : mes commissions",
    plus: "Plus",
  },
  /** La feuille « Plus » : ce que la barre du bas ne porte pas. */
  plusTitre: "Plus",
  plusFermer: "Fermer",
  plusAutres: "Autres rubriques",
  deconnexion: "Se déconnecter",
  deconnexionQuestion: "Se déconnecter ?",
  deconnexionExplication: "Tous vos liens d'accès seront coupés.",
  deconnexionConfirmer: "Me déconnecter",
  deconnexionAnnuler: "Annuler",
} as const;
