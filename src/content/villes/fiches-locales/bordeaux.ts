// Fiche locale Bordeaux : chiffres Urssaf (open.urssaf.fr) et geo.api.gouv.fr relevés le 2026-11-18 ; institutions et textes revus le 2026-12-02.
// Aucun chiffre sans source (voir les champs url*) ; la prose ne reprend que ces champs.
import type { FicheLocale } from "./types";

export const FICHE_BORDEAUX: FicheLocale = {
  slug: "bordeaux",
  nomVille: "Bordeaux",
  dateFiche: "2026-12-02",
  population: {
    valeur: 267991,
    source: "INSEE, population municipale, via geo.api.gouv.fr",
    url: "https://geo.api.gouv.fr/communes/33063?fields=nom,population,epci",
    consulteLe: "2026-11-18",
  },
  epci: {
    nom: "Bordeaux Métropole",
    code: "243300316",
    population: 843738,
    nombreCommunes: 28,
    source: "geo.api.gouv.fr (intercommunalités)",
    url: "https://geo.api.gouv.fr/epcis/243300316/communes?fields=nom,code,population",
    urlPopulation: "https://geo.api.gouv.fr/epcis/243300316?fields=nom,population",
    communes: [
      "Ambarès-et-Lagrave",
      "Ambès",
      "Artigues-près-Bordeaux",
      "Bassens",
      "Bègles",
      "Blanquefort",
      "Bordeaux",
      "Bouliac",
      "Bruges",
      "Carbon-Blanc",
      "Cenon",
      "Eysines",
      "Floirac",
      "Gradignan",
      "Le Bouscat",
      "Le Haillan",
      "Le Taillan-Médoc",
      "Lormont",
      "Martignas-sur-Jalle",
      "Mérignac",
      "Parempuyre",
      "Pessac",
      "Saint-Aubin-de-Médoc",
      "Saint-Louis-de-Montferrand",
      "Saint-Médard-en-Jalles",
      "Saint-Vincent-de-Paul",
      "Talence",
      "Villenave-d'Ornon",
    ],
    consulteLe: "2026-11-18",
  },
  entreprises: {
    millesime: 2025,
    perimetre: "commune",
    etablissements: 12402,
    salaries: 130124,
    urlTotal:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&where=code_commune%20in%20(%2233063%22)",
    urlSecteurs:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=secteur_na17%2C%20sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&group_by=secteur_na17&order_by=e%20desc&where=code_commune%20in%20(%2233063%22)&limit=20",
    source:
      "Urssaf, établissements employeurs et effectifs salariés du secteur privé, par commune et APE (au 31/12/2025)",
    consulteLe: "2026-11-18",
    secteurs: [
      {
        code: "MN",
        libelle: "Activités scientifiques, techniques et services administratifs",
        etablissements: 2940,
        salaries: 23303,
      },
      {
        code: "GZ",
        libelle: "Commerce",
        etablissements: 2205,
        salaries: 16717,
      },
      {
        code: "IZ",
        libelle: "Hébergement et restauration",
        etablissements: 1626,
        salaries: 13080,
      },
      {
        code: "RU",
        libelle: "Autres activités de services",
        etablissements: 1321,
        salaries: 8390,
      },
    ],
    infoCom: {
      etablissements: 672,
      salaries: 11159,
    },
    extras: {
      transports: {
        etablissements: 5,
        salaries: 1153,
      },
      agroalimentaire: {
        etablissements: 194,
        salaries: 1598,
      },
    },
  },
  institutions: [
    {
      nom: "Université de Bordeaux",
      categorie: "universite",
      url: "https://www.u-bordeaux.fr/",
      role: "grande université de recherche pluridisciplinaire",
      consulteLe: "2026-12-02",
    },
    {
      nom: "Aerospace Valley",
      categorie: "pole",
      url: "https://www.aerospace-valley.com/",
      role: "pôle de compétitivité de l’aéronautique, de l’espace et des drones",
      consulteLe: "2026-12-02",
    },
    {
      nom: "Alpha-RLH",
      categorie: "pole",
      url: "https://www.alpha-rlh.com/",
      role: "pôle de compétitivité deeptech de Nouvelle-Aquitaine : photonique, matériaux, électronique",
      consulteLe: "2026-12-02",
    },
    {
      nom: "Aéroport Bordeaux-Mérignac",
      categorie: "aeroport",
      url: "https://www.bordeaux.aeroport.fr/",
      role: "aéroport de la métropole",
      consulteLe: "2026-12-02",
    },
  ],
  prose: {
    tissu:
      "Sur le territoire communal de Bordeaux, l’Urssaf dénombre au 31 décembre 2025 un total de 12 402 établissements employeurs privés, pour 130 124 salariés. Le podium se joue entre trois familles : les activités scientifiques, techniques et administratives, en tête avec 2 940 établissements et 23 303 salariés ; le commerce, 2 205 établissements et 16 717 salariés ; l’hébergement-restauration, dont les 1 626 établissements emploient 13 080 personnes. Les autres services comptent 1 321 établissements. À l’écart, 672 établissements d’information et de communication occupent 11 159 salariés, et 194 établissements agroalimentaires, 1 598.",
    ecosysteme:
      "L’Université de Bordeaux se présente comme une grande université de recherche pluridisciplinaire, ancrée dans ses territoires et rayonnant à l’international. Deux pôles de compétitivité s’y ajoutent : Aerospace Valley, pour l’aéronautique, l’espace et les drones, et Alpha-RLH, pôle deeptech de Nouvelle-Aquitaine qui travaille sur la photonique, les matériaux et l’électronique. L’aéroport Bordeaux-Mérignac est la porte d’entrée aérienne de la métropole. Cette palette dit la variété des spécialités locales ; elle ne dit rien d’un lien commercial, il n’en existe aucun, et aucune entreprise privée n’est citée.",
    zone: "Bordeaux Métropole rassemble 28 communes et 843 738 habitants : Mérignac, Pessac, Talence, Bègles, Lormont, Blanquefort, Cenon, Floirac, Gradignan, Eysines et Saint-Médard-en-Jalles, entre autres. Axion-IA n’a pas de bureau bordelais ; la journée se passe dans vos locaux, à l’adresse que vous aurez indiquée lors du premier échange gratuit de 45 minutes. Matinée consacrée à l’audit (de 2 à 4 h), après-midi à la formation (4 h, 15 personnes au plus).",
  },
  faqLocale: [
    {
      q: "Les chiffres bordelais montrent-ils une filière dominante ?",
      a: "Aucune. La première branche, celle des activités scientifiques, techniques et administratives, ne rassemble que 2 940 établissements sur 12 402 ; le commerce en compte 2 205, l’hébergement-restauration 1 626, les autres services 1 321. Cette variété convient à une journée construite sur vos propres documents, courriels et devis, plutôt que sur un cas d’école venu d’ailleurs ou sur le vocabulaire d’une filière précise.",
    },
    {
      q: "La journée a-t-elle lieu à Mérignac, Pessac ou Talence ?",
      a: "Oui. Les 28 communes de la métropole sont concernées, de Mérignac à Villenave-d'Ornon, en passant par Gradignan, Eysines, Le Bouscat ou Bruges. L’audit du matin et la formation de l’après-midi, limitée à 15 personnes, se déroulent chez vous. Pour fixer le jour, l’adresse et les participants, réservez le premier échange gratuit de 45 minutes ; rien n’est engagé avant.",
    },
    {
      q: "Alpha-RLH et Aerospace Valley travaillent-ils avec vous ?",
      a: "Non : nous n’en sommes ni membre ni partenaire. Alpha-RLH, pôle deeptech de Nouvelle-Aquitaine, et Aerospace Valley, pôle de l’aéronautique et de l’espace, figurent ici comme repères publics, au côté de l’Université de Bordeaux et de l’aéroport de Mérignac. Aucune entreprise privée n’est citée. Les adresses officielles, relues avant publication, sont en pied de page : consultez-les directement pour juger de leurs activités.",
    },
  ],
  identite: {
    consulteLe: "2026-12-03",
    paragraphes: [
      {
        texte:
          "Le centre de Bordeaux, « Port de la Lune », est inscrit au patrimoine mondial de l’UNESCO depuis le 28 juin 2007, au titre des critères (ii) et (iv) ; la courbe de la Garonne qui lui donne son nom reste le fil des déambulations en ville.",
        sources: [
          "https://www.bordeaux.fr/bordeaux-port-de-la-lune-patrimoine-mondial-de-lunesco",
          "https://www.culture.gouv.fr/regions/drac-nouvelle-aquitaine/patrimoines-et-architecture-a-la-drac-nouvelle-aquitaine/bordeaux-port-de-la-lune-deux-mille-ans-d-histoire-inscrits-dans-la-ville",
        ],
      },
      {
        texte:
          "Face à la place de la Bourse, du XVIIIᵉ siècle, le Miroir d’eau, achevé en 2006 sur les quais, sert de point de rendez-vous : on y fixe volontiers une rencontre quand on vient du bureau ou d’un chantier.",
        sources: [
          "https://www.bordeaux-tourisme.com/sites/bordeaux_tourisme/files/parcours/pdf/2022-03/W_BDX_PLAN2022_NET%20%28003%29.pdf",
          "https://www.bordeaux-tourism.co.uk/sites-monuments/water-mirror",
        ],
      },
      {
        texte:
          "La Cité du Vin, quai de Bacalan, a été inaugurée le 31 mai 2016 et ouverte au public le 1ᵉʳ juin ; ce vaisseau d’architecture a donné à l’ancien quartier portuaire de Bacalan une nouvelle adresse pour recevoir ses invités.",
        sources: [
          "https://www.france.fr/en/article/visit-cite-vin-bordeaux/",
        ],
      },
    ],
  },
};
