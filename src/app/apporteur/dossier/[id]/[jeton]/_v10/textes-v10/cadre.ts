/** Textes du cadre V10 de l'espace (E-01). Tous les textes visibles du cadre vivent ici. */
export const TEXTES_CADRE = {
  aller: "Aller au contenu",
  marque: "Axion-IA.com",
  menu: "Navigation de l'espace",
  groupeTravail: "Mon travail",
  groupeRessources: "Mes ressources",
  declarer: "Déclarer une entreprise",
  /** « avec Axion-IA.com depuis mars 2026 » : le mois et l'année viennent de la contresignature. */
  depuis: (moisAnnee: string) => `avec Axion-IA.com depuis ${moisAnnee}`,
  aide: "Aide",
  monCompte: "Mon compte",
  autresPages: "Autres pages de l'espace",
  deconnexion: "Se déconnecter",
  deconnexionQuestion: "Se déconnecter ?",
  deconnexionExplication: "Tous vos liens d'accès seront coupés.",
  deconnexionConfirmer: "Me déconnecter",
} as const;
