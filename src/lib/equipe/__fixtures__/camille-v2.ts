/**
 * Fiche de mesure GAB-00 : « Camille, Lyon », forme écrite par « Ma page » v2.
 * Chaque réponse nécessaire est à sa longueur minimale ; une seule réponse facultative
 * (`terrain_phrase`) ; 2 secteurs ; 2 étapes. Données fictives.
 */
export interface FicheV2Fixture {
  readonly prenom: string;
  readonly ville: string;
  readonly departementCode: string;
  readonly jobTitle: string;
  readonly bioMd: string;
  readonly languages: readonly string[];
  readonly questionnaireVersion: "v2";
  readonly categoryAnswers: {
    readonly commun: { readonly presenteeComme: "collaboratrice" | "collaborateur" };
    readonly categorie: Readonly<Record<string, string>>;
  };
  /** Année de contresignature (donnée du site, pas une réponse). */
  readonly arrivee: { moisAnnee: string; moisAnneeCourt: string; aaaaMm: string; annee: number };
}

export const CAMILLE_V2: FicheV2Fixture = {
  prenom: "Camille",
  ville: "Lyon",
  departementCode: "69",
  jobTitle:
    "Ancienne cheffe d'agence dans le bâtiment, je fais connaître Axion-IA.com aux dirigeants du Rhône.",
  bioMd:
    "J'ai passé quinze ans dans le négoce de matériaux, d'abord au comptoir puis comme cheffe d'agence. J'y ai vu des artisans et des dirigeants de PME perdre des soirées entières sur leurs devis et leurs relances. Depuis 2026, je leur fais connaître Axion-IA.com, une entreprise française. J'aime les échanges simples, autour d'un café.",
  languages: [],
  questionnaireVersion: "v2",
  categoryAnswers: {
    commun: { presenteeComme: "collaboratrice" },
    categorie: {
      etape_1_periode: "2009 – 2024",
      etape_1_texte: "Cheffe d'agence dans le négoce de matériaux, à Vénissieux",
      etape_2_periode: "2004 – 2009",
      etape_2_texte: "Conseillère de vente au comptoir, à Lyon",
      secteur_1_nom: "Artisans du bâtiment",
      secteur_1_phrase:
        "Je connais leurs journées : chantier le matin, devis le soir. Beaucoup me disent manquer de temps.",
      secteur_2_nom: "Négoce de matériaux",
      secteur_2_phrase: "Je sais ce que représente une saison chargée au comptoir et au dépôt.",
      chemin_ia:
        "En 2025, j'ai vu un client artisan préparer en dix minutes un devis qui lui prenait une soirée, avec un outil d'IA appris à utiliser. Beaucoup d'entreprises passaient à côté, faute de repères.",
      pourquoi_axion:
        "Parce que j'ai rencontré l'équipe et que j'ai aimé sa façon de parler simplement de l'IA, sans jargon.",
      terrain_phrase: "L'IA, c'est pour les grandes entreprises, pas pour nous.",
    },
  },
  arrivee: {
    moisAnnee: "décembre 2026",
    moisAnneeCourt: "déc. 2026",
    aaaaMm: "2026-12",
    annee: 2026,
  },
};
