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
        libelle: "Administration, enseignement, santé et action sociale (secteur privé)",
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
      "Versailles compte, selon l’Urssaf à fin 2025, 3 139 employeurs privés et 31 949 salariés. Les services scientifiques, techniques et administratifs sont premiers : 949 établissements et 8 054 salariés. Le commerce suit avec 494 établissements, devant les autres services (343) et l’hébergement-restauration (326). Côté emploi, l’enseignement, la santé et l’action sociale privés atteignent 9 014 salariés dans 300 établissements. Les transports regroupent 57 établissements et 1 552 salariés, des structures nettement plus grandes que la moyenne. Pour les commerces de bouche, le marché Notre-Dame occupe des halles couvertes dont l’origine remonte au XVIIᵉ siècle.",
    ecosysteme:
      "Autour de Versailles, l’économie s’organise en plusieurs pôles. Le secteur de Satory Ouest fait l’objet d’un contrat régional de quartiers innovants et écologiques signé par Versailles Grand Parc et l’EPA Paris-Saclay. À Vélizy-Villacoublay, Inovel Parc compte parmi les grandes zones d’activités de l’ouest parisien, selon le guide des zones d’activités de l’agglomération. Bois-d’Arcy et Saint-Cyr-l’École se rattachent, dans la brochure de développement économique de 2025, à un pôle tourné vers le commerce, la santé et la logistique. À Jouy-en-Josas, HEC Paris tient son campus, et le musée de la Toile de Jouy retrace la manufacture d’Oberkampf. Systematic Paris-Region, Cap Digital et la CCI Paris Île-de-France complètent le paysage régional.",
    zone: "Le bassin versaillais dépasse les limites de la ville : Versailles Grand Parc réunit 18 communes et 270 584 habitants, de Buc et Jouy-en-Josas à Viroflay, Le Chesnay-Rocquencourt, Saint-Cyr-l’École et Vélizy-Villacoublay, jusqu’à Bièvres, en Essonne. La Journée IA se tient dans vos locaux : 2 à 4 h d’audit, puis 4 h de formation pour 15 participants au plus. Un entretien gratuit d’environ 45 minutes, préalable à toute réservation, en fixe la date et l’adresse.",
  },
  faqLocale: [
    {
      q: "Les services aux entreprises pèsent-ils si lourd à Versailles ?",
      a: "Oui, nettement : 949 établissements et 8 054 salariés au 31 décembre 2025, soit près du double des 494 établissements du commerce. Agence de conseil, bureau d’études ou commerçant des halles Notre-Dame, chacun part de ce qui se répète dans la semaine : l’audit du matin le relève, puis la formation de l’après-midi le travaille sur vos propres documents.",
    },
    {
      q: "Une entreprise de Vélizy-Villacoublay ou de Buc peut-elle réserver ?",
      a: "Oui : la demande vaut pour les 18 communes de l’agglomération, de Buc à Vélizy-Villacoublay, où s’étend Inovel Parc, l’une des grandes zones d’activités de l’ouest parisien. Le groupe formé compte 15 personnes au plus. Le jour et l’adresse sont arrêtés pendant l’entretien gratuit d’environ 45 minutes, avant toute réservation.",
    },
    {
      q: "Que montrent les chiffres de la santé et de l’enseignement privés ?",
      a: "Avec 300 établissements et 9 014 salariés (31 décembre 2025), l’enseignement, la santé et l’action sociale privés arrivent en tête par l’emploi. Reste à savoir ce qui, chez vous, prend du temps : école, clinique ou association, l’audit du matin le relève, puis des usages réalistes se testent l’après-midi sur vos pièces, sans scénario fixé d’avance.",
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
