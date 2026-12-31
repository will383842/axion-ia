// Textes propres à la page de Williams (`/fr/equipe/williams`), maquette validée `gabarit/v10b`.
// Aucun prix, aucune personne fictive, « Axion-IA.com » toujours en entier.

import { SLOGAN_AXION_COURT } from "@/lib/marque/slogan";

/** Mots du bandeau défilant sous le héros : l'offre, puis les lieux et le cadre. */
export const RUBAN_OFFRES = [
  "Journée IA",
  "Formation",
  "Intégration",
  "Coaching",
  "Audit IA",
  "Automatisation",
] as const;
export const RUBAN_LIEUX = [
  "Partout en France",
  "Données dans l’UE",
  "Entreprise française",
  "TPE, PME, associations",
  "Tous métiers",
] as const;

/** « Les repères » : trois grandes cartes colorées. */
export const REPERES_WILLIAMS = [
  {
    valeur: "4",
    unite: "offres",
    libelle: "Journée IA, formation, intégration, coaching",
  },
  { valeur: "3", unite: "", libelle: "étapes\u00a0: repérer, mettre en place, faire durer" },
  { valeur: "UE", unite: "", libelle: "Données hébergées dans l’Union européenne" },
] as const;

/** Pastilles au-dessus des cartes de repères. */
export const PASTILLES_WILLIAMS = [
  { libelle: "Entreprise française", icone: "entreprise" },
  { libelle: "Fondée par Williams Jullin", icone: "fonction" },
  { libelle: "Avis clients relus avant publication", icone: "donnees" },
] as const;

/** Parcours : l’entrée connue de tous (jamais une case « à fournir »). */
export const PARCOURS_CEO = {
  periode: "CEO",
  titre: "Fondateur et CEO d’Axion-IA.com",
  texte: "Il dirige collaborateurs et spécialistes.",
} as const;

/** « Ce que nous changeons » : trois cartes titrées. */
export const CHANGEMENTS_WILLIAMS = [
  {
    ill: "ill-mesure",
    titre: "Du temps rendu",
    texte: "Les tâches répétitives, nous les prenons en charge.",
  },
  {
    ill: "ill-integrer",
    titre: "Plus de productivité",
    texte: "L’IA est installée dans vos outils, sans tout réapprendre.",
  },
  {
    ill: "ill-coach",
    titre: "Plus de rentabilité",
    texte: "Nous chiffrons d’abord\u00a0; vous décidez ensuite.",
  },
] as const;

/** « Où nous intervenons ». */
export const ZONE_WILLIAMS = {
  titre: "Où nous intervenons\u00a0: partout en France",
  pastilles: ["Partout en France", "Données dans l’UE", "Siège à Grenoble"],
  chapeau: "Axion-IA.com répond aux demandes partout en France.",
  liens: [
    { href: "/implementation", titre: "La mise en place", precision: "L’IA dans vos outils" },
    { href: "/formations", titre: "Les formations", precision: "Vos équipes gardent la main" },
    {
      href: "/equipe",
      titre: "Les collaborateurs d’Axion-IA.com",
      precision: "Près de votre entreprise",
    },
  ],
} as const;

/** Appel final. */
export const APPEL_WILLIAMS = {
  titre: "Écrire à Williams ou réserver une visio",
  texte: "Sans engagement.",
  rassurance:
    "Votre message arrive à Williams et à l’équipe d’Axion-IA.com. Vous recevez aussitôt un e-mail pour réserver une visio si vous le souhaitez.",
  citation: SLOGAN_AXION_COURT,
  signature: "Williams Jullin, fondateur",
} as const;
