// Les TEXTES du cadre et du menu de l'espace apporteur, en un seul endroit : une
// garde peut les lire sans passer par le rendu. Aucun mot de pression ni de
// subordination ne doit y entrer (voir `INTERDITS_ESPACE` dans le test du cadre).

/** Sous-titre de « Ma page web » (menu actuel et V10 : une seule source). */
export const mapageSousTitre = "pour booster votre visibilité";

export const ONGLETS = {
  accueil: "Accueil",
  entreprises: "Entreprises",
  mapage: "Ma page web",
  commissions: "Commissions",
  stats: "Stats",
  challenge: "Challenge",
  documents: "Documents",
  supports: "Supports",
  factures: "Factures",
  aide: "Aide",
} as const;

export type Onglet = keyof typeof ONGLETS;

/**
 * Le MENU À CINQ ENTRÉES (réorganisation de l'espace, interrupteur `APPORTEUR_SUPPORTS_FICHES_ENABLED`) :
 * Accueil, Ma page web, Mes entreprises, Mes supports, Mes commissions, Mon compte (lot DS-27 : « Ma page web »
 * devient une entrée à part, juste après « Accueil » ; décision du fondateur du 10/12 : le menu passe de cinq à six
 * entrées sur ordinateur). Les autres pages gardent leur adresse
 * et se rejoignent par une rangée de liens sous le titre (`SOUS_ONGLETS`).
 */
export const MENU_LONG = {
  accueil: "Accueil",
  mapage: "Ma page web",
  entreprises: "Mes entreprises",
  supports: "Mes supports",
  commissions: "Mes commissions",
  documents: "Mon compte",
} as const;

/** Les libellés de la barre du bas (téléphone) et du lien « Compte » de l'en-tête. */
export const MENU_COURT = {
  accueil: "Accueil",
  mapage: "Ma page web",
  entreprises: "Entreprises",
  supports: "Supports",
  commissions: "Commissions",
  documents: "Compte",
} as const;

export type OngletMenu = keyof typeof MENU_LONG;

/**
 * Changement d'adresse e-mail allumé : l'entrée « Mon compte » menait à « Mes documents », ce qui trompait. Elle
 * prend le nom de sa page ; « Mon compte » désigne alors le bloc qui porte l'adresse e-mail et le compte bancaire.
 * Interrupteur éteint : les libellés d'avant, à l'identique.
 */
export const MENU_DOCUMENTS_RENOMME = { long: "Mes documents", court: "Documents" } as const;

/** Les liens sous le titre d'une rubrique : les pages qui n'ont plus d'entrée de menu. */
export const SOUS_ONGLETS = {
  titre: "Dans cette rubrique",
  commissions: {
    commissions: "À venir et versé",
    factures: "Mes factures",
    stats: "Mon année en chiffres",
  },
  documents: {
    documents: "Mes documents",
    mapage: "Ma page web",
    challenge: "Challenge du mois",
    aide: "Aide",
  },
} as const;

export const TEXTES_ESPACE = {
  marque: "AXION·IA",
  marqueCom: "Axion-IA.com",
  quitter: "Se déconnecter",
  quitterCourt: "Quitter",
  menu: "Navigation de l'espace",
  bonjour: (p: string) => `Bonjour ${p}`,
} as const;

/**
 * Textes de la vue « administrateur » (plan ACCES-ESPACE-APPORTEUR, lot 2) : l'équipe voit
 * l'espace d'un apporteur en lecture seule. Français très simple, un seul endroit.
 */
export const TEXTES_CONSOLE = {
  /** L'encart qui remplace un bouton ou un formulaire de l'apporteur. */
  actionReservee: (libelle: string) =>
    `Ici, l'apporteur voit le bouton « ${libelle} ». Il ne fonctionne pas dans la vue administrateur.`,
  /** Ce qui suit un lien qui ne s'ouvre pas en vue administrateur. */
  lienInerte: "(lien actif pour l'apporteur)",
  bandeauTitre: "Vue administrateur — lecture seule",
  bandeauTexte: (nomComplet: string) =>
    `Vous voyez l'espace de ${nomComplet}, tel qu'il s'affiche pour l'apporteur. Rien ne fonctionne ici : aucun bouton n'agit à sa place, rien n'est modifié.`,
  bandeauRetour: "← Revenir à la fiche",
} as const;
