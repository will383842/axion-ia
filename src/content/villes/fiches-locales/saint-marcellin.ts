// Fiche locale Saint-Marcellin : chiffres Urssaf (open.urssaf.fr) et geo.api.gouv.fr relevés le 2026-12-03.
// Aucun chiffre sans source (voir les champs url*) ; la prose ne reprend que ces champs.
import type { FicheLocale } from "./types";

export const FICHE_SAINT_MARCELLIN: FicheLocale = {
  slug: "saint-marcellin",
  nomVille: "Saint-Marcellin",
  dateFiche: "2026-12-03",
  population: {
    valeur: 7700,
    source: "INSEE, population municipale, via geo.api.gouv.fr",
    url: "https://geo.api.gouv.fr/communes/38416?fields=nom,population,epci",
    consulteLe: "2026-12-03",
  },
  epci: {
    nom: "CC Saint-Marcellin Vercors Isère Communauté",
    code: "200070431",
    population: 45296,
    nombreCommunes: 47,
    source: "geo.api.gouv.fr (intercommunalités)",
    url: "https://geo.api.gouv.fr/epcis/200070431/communes?fields=nom,code,population",
    urlPopulation: "https://geo.api.gouv.fr/epcis/200070431?fields=nom,population",
    communes: [
      "L'Albenc",
      "Auberives-en-Royans",
      "Beaulieu",
      "Beauvoir-en-Royans",
      "Bessins",
      "Chantesse",
      "Chasselay",
      "Châtelus",
      "Chatte",
      "Chevrières",
      "Choranche",
      "Cognin-les-Gorges",
      "Cras",
      "Izeron",
      "Malleval-en-Vercors",
      "Montagne",
      "Montaud",
      "Morette",
      "Murinais",
      "Serre-Nerpol",
      "Notre-Dame-de-l'Osier",
      "Poliénas",
      "Pont-en-Royans",
      "Presles",
      "Quincieu",
      "Rencurel",
      "La Rivière",
      "Rovon",
      "Saint-André-en-Royans",
      "Saint Antoine l'Abbaye",
      "Saint-Appolinard",
      "Saint-Bonnet-de-Chavagne",
      "Saint-Gervais",
      "Saint-Hilaire-du-Rosier",
      "Saint-Just-de-Claix",
      "Saint-Lattier",
      "Saint-Marcellin",
      "Saint-Pierre-de-Chérennes",
      "Saint-Quentin-sur-Isère",
      "Saint-Romans",
      "Saint-Sauveur",
      "Saint-Vérand",
      "La Sône",
      "Têche",
      "Varacieux",
      "Vatilieu",
      "Vinay",
    ],
    consulteLe: "2026-12-03",
  },
  entreprises: {
    millesime: 2025,
    perimetre: "commune",
    etablissements: 272,
    salaries: 2257,
    urlTotal:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&where=code_commune%20in%20%28%2238416%22%29",
    urlSecteurs:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=secteur_na17%2C%20sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&group_by=secteur_na17&order_by=e%20desc&where=code_commune%20in%20%28%2238416%22%29&limit=20",
    source:
      "Urssaf, établissements employeurs et effectifs salariés du secteur privé, par commune et APE (au 31/12/2025)",
    consulteLe: "2026-12-03",
    secteurs: [
      {
        code: "GZ",
        libelle: "Commerce",
        etablissements: 66,
        salaries: 331,
      },
      {
        code: "MN",
        libelle: "Activités scientifiques, techniques et services administratifs",
        etablissements: 53,
        salaries: 498,
      },
      {
        code: "RU",
        libelle: "Autres activités de services",
        etablissements: 30,
        salaries: 84,
      },
      {
        code: "OQ",
        libelle: "Administration, enseignement, santé et action sociale (part privée)",
        etablissements: 25,
        salaries: 219,
      },
      {
        code: "FZ",
        libelle: "Construction",
        etablissements: 19,
        salaries: 171,
      },
      {
        code: "KZ",
        libelle: "Activités financières et d'assurance",
        etablissements: 18,
        salaries: 84,
      },
      {
        code: "IZ",
        libelle: "Hébergement et restauration",
        etablissements: 16,
        salaries: 57,
      },
      {
        code: "C5",
        libelle: "Autres produits industriels",
        etablissements: 14,
        salaries: 429,
      },
    ],
    infoCom: {
      etablissements: 6,
      salaries: 11,
    },
    extras: {
      transports: {
        etablissements: 5,
        salaries: 107,
      },
      agroalimentaire: {
        etablissements: 9,
        salaries: 60,
      },
    },
  },
  institutions: [],
  prose: {
    tissu:
      "L’Urssaf recense à Saint-Marcellin, fin 2025, 272 employeurs privés et 2 257 salariés. Le commerce arrive premier (66 établissements, 331 salariés), suivi des services scientifiques et administratifs (53 et 498). L’industrie pèse lourd pour une petite ville : 14 établissements des autres industries emploient 429 salariés, soit plus que les 66 commerces. L’information et la communication ne comptent que 6 établissements.",
    ecosysteme:
      "Le Territoire d’industrie Saint-Marcellin Vercors – Bièvre Isère, label d’État renouvelé en 2025, est formé, selon une lettre d’information de Bièvre Isère, par la communauté de communes avec Bièvre Isère. D’après le site de la ville, Saint-Marcellin Vercors Isère Communauté exerce la compétence du développement économique, gère vingt-deux zones d’activités et décrit un territoire à la dynamique industrielle supérieure à la moyenne. À Chatte, la Galicière, ancienne fabrique de soie, témoigne de l’industrie dauphinoise.",
    zone: "Entre le Vercors et la vallée de l’Isère, Saint-Marcellin est l’une des 47 communes de Saint-Marcellin Vercors Isère Communauté (45 296 habitants), avec Vinay, Chatte, Saint-Lattier, Pont-en-Royans et Saint-Antoine-l’Abbaye. Selon un dossier publié par la DREAL en 2025, la communauté porte à Vinay le projet de zone d’activités des Levées. La Journée IA se tient dans vos locaux : 2 à 4 h d’audit, puis 4 h de formation, 15 personnes au plus, après un échange gratuit de 45 minutes qui précède toute réservation.",
  },
  faqLocale: [
    {
      q: "L’industrie emploie-t-elle davantage que le commerce à Saint-Marcellin ?",
      a: "Au regard des effectifs, oui : l’Urssaf dénombre 429 salariés répartis dans 14 établissements industriels, contre 331 pour 66 commerces (31 décembre 2025). Le commerce l’emporte toutefois par les adresses. Peu importe, pour la journée : qu’il s’agisse d’un atelier du Sud-Grésivaudan ou d’une boutique de centre-ville, on part de ce que votre équipe refait sans cesse.",
    },
    {
      q: "Une entreprise de Vinay ou de Chatte peut-elle réserver ?",
      a: "Oui : la demande vaut pour les 47 communes de la communauté, de Pont-en-Royans à Chatte, Vinay comprise. La formation est plafonnée à 15 participants. Le Diagnostic IA gratuit, quarante-cinq minutes de discussion, tranche la date et l’adresse avant tout engagement.",
    },
    {
      q: "Que signifie le Territoire d’industrie pour une petite structure ?",
      a: "Rien d’automatique. Ce label territorial sert ici de repère, jamais de partenariat. Pour 272 employeurs et 2 257 salariés, la commune compte surtout de petites équipes, où chaque heure gagnée sur un courriel ou un devis compte. L’audit répertorie ces tâches ; la formation en travaille quelques-unes sur pièces réelles, au rythme de vos habitudes.",
    },
  ],
  identite: {
    consulteLe: "2026-12-03",
    paragraphes: [
      {
        texte:
          "Le Saint-Marcellin, fromage de lait entier de vache, cru ou thermisé, porte le nom de la ville et bénéficie depuis 2013 de l’indication géographique protégée (IGP) « Saint-Marcellin » ; les plus anciens écrits qui le mentionnent remontent au règne de Louis XI. Le Saint-Félicien, autre fromage de lait de vache, est fabriqué sur le territoire, notamment à Saint-Just-de-Claix : une spécialité voisine plutôt que de la seule ville.",
        sources: [
          "https://www.inao.gouv.fr/produit/saint-marcellin-17274",
          "https://extranet.inao.gouv.fr/fichier/cdcigpsaint-marcellinv2.pdf",
          "https://tourisme.saintmarcellin-vercors-isere.fr/sejourner/gastronomie/producteurs-locaux/103835_fromagerie-de-letoile-du-vercors/%2B33476644064/",
        ],
      },
      {
        texte:
          "Le grand marché du samedi se tient place du Champ-de-Mars de 7 h à 12 h 30, et un marché alimentaire occupe la place d’Armes le mardi et le vendredi matin. La porte de Beauvoir, qui ouvrait l’enceinte vers le château du même nom, résidence du dauphin Humbert II, les remparts qui ont entouré la ville jusqu’au début du XIXᵉ siècle et les quatre grands couvents (Carmes, Ursulines, Visitandines, Récollets) rappellent une cité fortifiée dont la première mention remonte à 1083, avec une charte de 1343. Le Bateau ivre, maison construite en 1956, œuvre commune de Pierre Székely, Vera Székely et André Borderie, est inscrit aux monuments historiques depuis 2007.",
        sources: [
          "https://tourisme.saintmarcellin-vercors-isere.fr/noesit/!/fiche/grand-marche-de-saint-marcellin-120738/",
          "https://www.saint-marcellin.fr/",
          "https://www.saint-marcellin.fr/wp-content/uploads/2023/01/Patrimoine-de-Saint-Marcellin-circuits.pdf",
          "https://www.saint-marcellin.fr/un-peu-dhistoire/",
        ],
      },
    ],
  },
};
