/**
 * Données propres à chaque région d'outre-mer (audit GEO V2, lot L24). Chaque fait porte sa source
 * officielle, relevée en ligne le 23 décembre 2026. Aucune présence locale n'est prétendue ; les
 * tâches citées dans `lecture` sont des exemples, pas des clients.
 */
export interface FaitSource {
  readonly texte: string;
  readonly libelle: string;
  readonly url: string;
}

export interface DonneesOutreMer {
  readonly faits: ReadonlyArray<FaitSource>;
  readonly lecture: string;
}

const SECTEURS = {
  libelle: "INSEE, créations d’entreprises par secteur d’activité en 2025",
  url: "https://www.insee.fr/fr/statistiques/2134432",
} as const;
const EVOLUTION = {
  libelle: "INSEE Première n° 2092, les créations d’entreprises en 2025",
  url: "https://www.insee.fr/fr/statistiques/8721354",
} as const;

export const DONNEES_OUTRE_MER: Readonly<Record<string, DonneesOutreMer>> = {
  guadeloupe: {
    faits: [
      {
        texte: "La Guadeloupe a enregistré 9 147 créations d’entreprises en 2025.",
        ...SECTEURS,
      },
      {
        texte: "Sur un an, ces créations ont progressé de 12 %.",
        ...EVOLUTION,
      },
      {
        texte:
          "Parmi ces nouvelles entreprises, 28,5 % relèvent du commerce, des transports, de l’hébergement ou de la restauration, 7,8 % de la construction et 6,2 % de l’industrie.",
        ...SECTEURS,
      },
      {
        texte:
          "Fin 2025, l’archipel comptait 128 432 salariés, un emploi salarié globalement stable.",
        libelle: "IEDOM, rapport annuel économique 2025 de la Guadeloupe",
        url: "https://www.iedom.fr/IMG/pdf/iedom_guadeloupe_-_rapport_annuel_economique_-_2025_vf.pdf",
      },
    ],
    lecture:
      "Sur un archipel, une commande oubliée ou un devis parti trop tard se rattrape mal. Le matin, nous regardons par exemple comment vous suivez vos approvisionnements entre Grande-Terre, Basse-Terre et les îles, et comment vos réservations ou vos bons de livraison sont ressaisis.",
  },
  martinique: {
    faits: [
      {
        texte:
          "En Martinique, 8 104 entreprises ont vu le jour en 2025, dont 62,0 % dans les « autres services », qui réunissent notamment les activités spécialisées, techniques et de soutien.",
        ...SECTEURS,
      },
      {
        texte: "Sur un an, le nombre de créations y a progressé de 11 %.",
        ...EVOLUTION,
      },
      {
        texte: "La Martinique comptait 131 431 salariés à la fin de l’année 2025.",
        libelle: "IEDOM, rapport annuel économique 2025 de la Martinique",
        url: "https://www.iedom.fr/IMG/pdf/rapport_annuel_martinique_2025.pdf",
      },
    ],
    lecture:
      "Quand les services pèsent aussi lourd, le temps d’un cabinet, d’une agence ou d’un bureau d’études part souvent dans l’écrit : comptes rendus, propositions, réponses aux courriels, dossiers à monter. Ce sont des exemples de tâches que nous examinons avec vous, avant de former les personnes qui les font.",
  },
  guyane: {
    faits: [
      {
        texte:
          "La Guyane a enregistré 3 966 créations d’entreprises en 2025 : 29,9 % dans le commerce, les transports, l’hébergement et la restauration, 14,7 % dans la construction.",
        ...SECTEURS,
      },
      {
        texte: "Ces créations ont augmenté de 12 % par rapport à 2024.",
        ...EVOLUTION,
      },
      {
        texte:
          "La Collectivité Territoriale de Guyane s’est dotée d’un Schéma global du numérique, qui compte parmi ses objectifs la transition numérique des très petites entreprises.",
        libelle: "Collectivité Territoriale de Guyane, Schéma global du numérique",
        url: "https://www.ctguyane.fr/www/wp-content/uploads/2023/05/schema-global-du-numerique-de-la-guyane-strategie-vf.pdf",
      },
    ],
    lecture:
      "La construction tient ici une place bien plus forte qu’en Guadeloupe, en Martinique ou à La Réunion. Pour une entreprise de travaux, nos exemples sont les métrés, les devis, les comptes rendus de chantier et les pièces d’un appel d’offres ; pour un transporteur, les bons et les tournées.",
  },
  "la-reunion": {
    faits: [
      {
        texte:
          "La Réunion a compté 15 441 créations d’entreprises en 2025 : 50,5 % dans les autres services, 28,1 % dans le commerce, les transports, l’hébergement et la restauration, 10,6 % dans l’administration, l’enseignement, la santé et l’action sociale.",
        ...SECTEURS,
      },
      {
        texte: "La hausse atteint 18 % en un an, l’une des plus fortes de France.",
        ...EVOLUTION,
      },
      {
        texte:
          "En 2025, le cyclone Garance et l’épidémie de chikungunya ont freiné la reprise, en particulier dans l’agriculture, le tourisme et la construction.",
        libelle: "IEDOM, rapport annuel économique 2025 de La Réunion",
        url: "https://www.iedom.fr/Publication-du-Rapport-annuel-economique-de-La-Reunion-2025?lang=fr",
      },
    ],
    lecture:
      "Cabinets de santé, organismes d’enseignement et associations d’action sociale ont leurs propres écritures : plannings, convocations, bilans d’activité, courriers aux familles ou aux adhérents. Un aléa climatique ou sanitaire les multiplie d’un coup ; nous regardons ce qui peut être préparé d’avance et validé par vous.",
  },
  mayotte: {
    faits: [
      {
        texte:
          "Au 1er janvier 2026, Mayotte comptait 323 153 habitants, soit 26 % de plus qu’au recensement de 2017.",
        libelle: "Blog de l’INSEE, premiers résultats du recensement exhaustif de Mayotte",
        url: "https://blog.insee.fr/premiers-resultats-du-rp-exhaustif-a-mayotte/",
      },
      {
        texte:
          "Les créations d’entreprises y ont atteint 2 301 en 2025, dont 55,9 % dans le commerce, les transports, l’hébergement et la restauration, et 11,3 % dans la construction.",
        ...SECTEURS,
      },
      {
        texte:
          "L’IEDOM décrit 2025 comme une année de transition, portée par les besoins de la reconstruction après le cyclone.",
        libelle: "IEDOM, rapport annuel économique 2025 de Mayotte",
        url: "https://www.iedom.fr/IMG/pdf/ra_2025-mayotte.pdf",
      },
    ],
    lecture:
      "Avec autant de commerces et d’entreprises récentes, les habitudes de gestion se prennent maintenant. Exemples pour le matin : tenir un stock sans le recompter à la main, relancer les factures impayées, répondre aux fournisseurs, préparer les pièces demandées pour un chantier de reconstruction.",
  },
};
