// ⚠️ Fixtures FABRIQUÉES d'après la documentation de la Search Console : à remplacer par l'export réel de Will.
export const APERCU_FR = [
  {
    nom: "Graphique.csv",
    texte: "Date,Non indexées,Indexées\n2026-12-06,4000,4522\n2026-12-07,4012,4522\n",
  },
  {
    nom: "Tableau.csv",
    texte:
      "Raison,Source,Validation,Pages\nExplorée : actuellement non indexée,Google,Non démarrée,2181\nIntrouvable (404),Site Web,Non démarrée,1670\nEn-tête inconnu de Google,Google,Non démarrée,3\n",
  },
];
export const APERCU_EN = [
  { nom: "Chart.csv", texte: "Date,Not indexed,Indexed\n2026-12-07,4012,4522\n" },
  {
    nom: "Table.csv",
    texte:
      "Reason,Source,Validation,Pages\nCrawled - currently not indexed,Google,Not Started,2181\n",
  },
];
export const MOTIF_FR = [
  { nom: "Graphique.csv", texte: "Date,Pages\n2026-12-06,1660\n2026-12-07,1670\n" },
  {
    nom: "Tableau.csv",
    texte:
      "URL,Dernière exploration\nhttps://axion-ia.com/fr/blog/%E9t%E9,2026-12-05\nhttp://www.axion-ia.com/fr/a?b=2&amp;a=1,2026-12-04\nhttps://exemple.org/hors-site,2026-12-04\n",
  },
  {
    nom: "Métadonnées.csv",
    texte: "Propriété,Valeur\nProblème,Introuvable (404)\nPropriété,sc-domain:axion-ia.com\n",
  },
];
