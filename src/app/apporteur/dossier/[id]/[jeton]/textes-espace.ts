// Les TEXTES du cadre et du menu de l'espace apporteur, en un seul endroit : une
// garde peut les lire sans passer par le rendu. Aucun mot de pression ni de
// subordination ne doit y entrer (voir `INTERDITS_ESPACE` dans le test du cadre).

export const ONGLETS = {
  accueil: "Accueil",
  entreprises: "Entreprises",
  commissions: "Commissions",
  stats: "Stats",
  challenge: "Challenge",
  documents: "Documents",
  factures: "Factures",
  aide: "Aide",
} as const;

export type Onglet = keyof typeof ONGLETS;

export const TEXTES_ESPACE = {
  marque: "AXION·IA",
  quitter: "Se déconnecter",
  quitterCourt: "Quitter",
  menu: "Navigation de l'espace",
  bonjour: (p: string) => `Bonjour ${p}`,
} as const;
