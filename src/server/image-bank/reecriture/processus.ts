// G9-11 : les activités d'une entreprise qui pèsent sur la rentabilité, la
// productivité et le chiffre d'affaires, en mots de dirigeant. Chaque fiche
// choisit celle(s) que SON image évoque. L'objectif est un but recherché,
// jamais un résultat promis.

export const PROCESSUS = [
  {
    id: "trouver-clients",
    libelle: "Trouver des clients",
    objectif: "pour mieux vous faire connaître et mieux vendre",
  },
  {
    id: "devis-relances",
    libelle: "Devis et relances",
    objectif: "pour gagner du temps sur vos devis et vos relances",
  },
  {
    id: "suivi-commercial",
    libelle: "Suivi commercial",
    objectif: "pour mieux suivre chaque demande jusqu'à la réponse",
  },
  {
    id: "relation-client",
    libelle: "Relation et fidélisation client",
    objectif: "pour mieux répondre à vos clients et les garder",
  },
  {
    id: "paperasse-facturation",
    libelle: "Paperasse et facturation",
    objectif: "pour passer moins de soirées dans les papiers",
  },
  {
    id: "impayes",
    libelle: "Impayés",
    objectif: "pour suivre plus facilement les factures en retard",
  },
  {
    id: "planning",
    libelle: "Planning",
    objectif: "pour organiser les semaines avec moins de pression",
  },
  {
    id: "recrutement",
    libelle: "Recrutement et arrivée des nouveaux",
    objectif: "pour recruter et accueillir en y passant moins de temps",
  },
  {
    id: "achats-stocks",
    libelle: "Achats et stocks",
    objectif: "pour mieux suivre ce que vous achetez et ce qu'il vous reste",
  },
  {
    id: "production-chantier",
    libelle: "Production et chantier",
    objectif: "pour que le travail avance avec moins d'allers-retours",
  },
  {
    id: "qualite",
    libelle: "Qualité",
    objectif: "pour repérer plus tôt les erreurs et les oublis",
  },
  {
    id: "communication",
    libelle: "Communication",
    objectif: "pour parler de votre travail sans y passer vos soirées",
  },
  {
    id: "pilotage-chiffres",
    libelle: "Pilotage des chiffres",
    objectif: "pour voir plus clair sur ce qui rapporte et ce qui coûte",
  },
] as const;

export type ProcessusId = (typeof PROCESSUS)[number]["id"];

export const PROCESSUS_IDS: ReadonlySet<string> = new Set(PROCESSUS.map((p) => p.id));
