// Fiche locale Versailles : chiffres Urssaf (open.urssaf.fr) et geo.api.gouv.fr relevés le 2026-12-03.
// Aucun chiffre sans source (voir les champs url*) ; la prose ne reprend que ces champs.
import type { FicheLocale } from "./types";

export const FICHE_VERSAILLES: FicheLocale = {
  slug: "versailles",
  nomVille: "Versailles",
  dateFiche: "2026-12-03",
  population: {
    valeur: 84095,
    source: "INSEE, population municipale, via geo.api.gouv.fr",
    url: "https://geo.api.gouv.fr/communes/78646?fields=nom,population,epci",
    consulteLe: "2026-12-03",
  },
  epci: {
    nom: "CA Versailles Grand Parc (CAVGP)",
    code: "247800584",
    population: 270584,
    nombreCommunes: 18,
    source: "geo.api.gouv.fr (intercommunalités)",
    url: "https://geo.api.gouv.fr/epcis/247800584/communes?fields=nom,code,population",
    urlPopulation: "https://geo.api.gouv.fr/epcis/247800584?fields=nom,population",
    communes: [
      "Bailly",
      "Bois-d'Arcy",
      "Bougival",
      "Buc",
      "La Celle-Saint-Cloud",
      "Châteaufort",
      "Le Chesnay-Rocquencourt",
      "Fontenay-le-Fleury",
      "Jouy-en-Josas",
      "Les Loges-en-Josas",
      "Noisy-le-Roi",
      "Rennemoulin",
      "Saint-Cyr-l'École",
      "Toussus-le-Noble",
      "Vélizy-Villacoublay",
      "Versailles",
      "Viroflay",
      "Bièvres",
    ],
    consulteLe: "2026-12-03",
  },
  entreprises: {
    millesime: 2025,
    perimetre: "commune",
    etablissements: 3139,
    salaries: 31949,
    urlTotal:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&where=code_commune%20in%20%28%2278646%22%29",
    urlSecteurs:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=secteur_na17%2C%20sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&group_by=secteur_na17&order_by=e%20desc&where=code_commune%20in%20%28%2278646%22%29&limit=20",
    source:
      "Urssaf, établissements employeurs et effectifs salariés du secteur privé, par commune et APE (au 31/12/2025)",
    consulteLe: "2026-12-03",
    secteurs: [
      {
        code: "MN",
        libelle: "Activités scientifiques, techniques et services administratifs",
        etablissements: 949,
        salaries: 8054,
      },
      {
        code: "GZ",
        libelle: "Commerce",
        etablissements: 494,
        salaries: 2885,
      },
      {
        code: "RU",
        libelle: "Autres activités de services",
        etablissements: 343,
        salaries: 2230,
      },
      {
        code: "IZ",
        libelle: "Hébergement et restauration",
        etablissements: 326,
        salaries: 2814,
      },
      {
        code: "OQ",
        libelle: "Administration, enseignement, santé et action sociale (part privée)",
        etablissements: 300,
        salaries: 9014,
      },
      {
        code: "KZ",
        libelle: "Activités financières et d'assurance",
        etablissements: 170,
        salaries: 1144,
      },
      {
        code: "JZ",
        libelle: "Information et communication",
        etablissements: 150,
        salaries: 1111,
      },
      {
        code: "FZ",
        libelle: "Construction",
        etablissements: 149,
        salaries: 1412,
      },
    ],
    infoCom: {
      etablissements: 150,
      salaries: 1111,
    },
    extras: {
      transports: {
        etablissements: 57,
        salaries: 1552,
      },
      agroalimentaire: {
        etablissements: 46,
        salaries: 438,
      },
    },
  },
  institutions: [
    {
      nom: "Systematic Paris-Region",
      categorie: "pole",
      url: "https://www.systematic-paris-region.org/",
      role: "pôle de compétitivité consacré aux Deep Tech",
      consulteLe: "2026-12-03",
    },
    {
      nom: "Cap Digital",
      categorie: "pole",
      url: "https://www.capdigital.com/",
      role: "pôle de compétitivité du numérique et de la transition écologique",
      consulteLe: "2026-12-03",
    },
    {
      nom: "CCI Paris Île-de-France",
      categorie: "cci",
      url: "https://www.cci-paris-idf.fr/",
      role: "chambre qui accompagne la création et le développement des entreprises",
      consulteLe: "2026-12-03",
    },
  ],
  prose: {
    tissu:
      "Versailles compte, selon l’Urssaf à fin 2025, 3 139 employeurs privés et 31 949 salariés. Les services scientifiques, techniques et administratifs sont premiers : 949 établissements et 8 054 salariés. Le commerce suit avec 494 établissements, devant les autres services (343) et l’hébergement-restauration (326). Côté emploi, la part privée de l’administration, de l’enseignement et de la santé atteint 9 014 salariés dans 300 établissements, et l’information-communication compte 150 établissements et 1 111 salariés.",
    ecosysteme:
      "Selon des documents publics de l’agglomération et de la Région, le secteur de Satory Ouest, à Versailles, est concerné par un contrat régional de quartiers innovants et écologiques signé par Versailles Grand Parc et l’EPA Paris-Saclay. Ce repère reste local ; les trois suivants sont régionaux : les pôles de compétitivité Systematic Paris-Region (Deep Tech) et Cap Digital (numérique), ainsi que la CCI Paris Île-de-France. Aucun lien contractuel ne nous unit à ces structures franciliennes, qui ne sont pas des relais locaux : lire leurs sites aide seulement à situer l’écosystème d’innovation autour de Satory.",
    zone: "Versailles est l’une des 18 communes de Versailles Grand Parc (270 584 habitants), avec Le Chesnay-Rocquencourt, Viroflay, Vélizy-Villacoublay, Saint-Cyr-l’École et Buc. Rien n’y est installé de notre côté : la journée se déroule chez vous, 2 à 4 h d’audit puis 4 h de formation pour 15 participants au plus, après un entretien gratuit de 45 minutes qui arrête date et lieu.",
  },
  faqLocale: [
    {
      q: "Les services aux entreprises pèsent-ils si lourd à Versailles ?",
      a: "Oui, nettement : 949 établissements et 8 054 salariés au 31 décembre 2025, soit près du double des 494 commerces. Pour la journée, ce poids ne change rien à la méthode : agence de conseil, bureau d’études ou boutique du marché Notre-Dame, tous partent de ce qui se répète dans la semaine, relevé pendant l’audit puis travaillé l’après-midi.",
    },
    {
      q: "Une entreprise de Vélizy-Villacoublay ou de Buc peut-elle réserver ?",
      a: "Oui : la demande vaut pour les 18 communes de l’agglomération, de Buc à Vélizy-Villacoublay. Aucun bureau versaillais de notre côté ; nous intervenons dans vos locaux, avec une formation de 15 personnes au plus. Le Diagnostic IA gratuit permet de convenir du jour et de l’adresse, avant toute réservation.",
    },
    {
      q: "Que montrent les chiffres de la santé et de l’enseignement privés ?",
      a: "Avec 300 établissements et 9 014 salariés (31 décembre 2025), la part privée de l’administration, de l’enseignement et de la santé est première par l’emploi. Reste à savoir ce qui, chez vous, prend du temps : le matin, nous le relevons ; l’après-midi, des usages réalistes se testent sur vos pièces, sans scénario fixé d’avance.",
    },
  ],
  identite: {
    consulteLe: "2026-12-03",
    paragraphes: [
      {
        texte:
          "Le Potager du Roi, aménagé entre 1678 et 1683 par Jean-Baptiste de La Quintinie pour Louis XIV, cultive toujours des légumes et plusieurs milliers d’arbres fruitiers, et abrite l’École nationale supérieure de paysage. Le bon geste, répété, y produit ses effets.",
        sources: [
          "https://www.versailles.fr/220/decouvrir-versailles/histoire-de-versailles/curiosites-botaniques.htm",
          "https://www.versaillesgrandparc.fr/1236-5603/au-quotidien/la-culture-pour-tous/catalogue-des-visites-scolaires/ficheAnnu/potager-du-roi.htm",
        ],
      },
      {
        texte:
          "Le parc du château vit au rythme des Grandes Eaux Musicales, chaque samedi et dimanche, d’avril au 1ᵉʳ novembre pour la saison 2026. Ces jours-là, la ville se peuple de promeneurs : mieux vaut caler ses rendez-vous en conséquence.",
        sources: ["https://bienvenue.chateauversailles.fr/fr/parc/bienvenue"],
      },
    ],
  },
};
