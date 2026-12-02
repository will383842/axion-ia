// Fiche locale Orléans : chiffres Urssaf (open.urssaf.fr) et geo.api.gouv.fr relevés le 2026-12-02.
// Aucun chiffre sans source (voir les champs url*) ; la prose ne reprend que ces champs.
import type { FicheLocale } from "./types";

export const FICHE_ORLEANS: FicheLocale = {
  slug: "orleans",
  nomVille: "Orléans",
  dateFiche: "2026-12-02",
  population: {
    valeur: 116357,
    source: "INSEE, population municipale, via geo.api.gouv.fr",
    url: "https://geo.api.gouv.fr/communes/45234?fields=nom,population,epci",
    consulteLe: "2026-12-02",
  },
  epci: {
    nom: "Orléans Métropole",
    code: "244500468",
    population: 297350,
    nombreCommunes: 22,
    source: "geo.api.gouv.fr (intercommunalités)",
    url: "https://geo.api.gouv.fr/epcis/244500468/communes?fields=nom,code,population",
    urlPopulation: "https://geo.api.gouv.fr/epcis/244500468?fields=nom,population",
    communes: [
      "Boigny-sur-Bionne",
      "Bou",
      "Chanteau",
      "Chécy",
      "Combleux",
      "Fleury-les-Aubrais",
      "Ingré",
      "La Chapelle-Saint-Mesmin",
      "Mardié",
      "Marigny-les-Usages",
      "Olivet",
      "Orléans",
      "Ormes",
      "Saint-Cyr-en-Val",
      "Saint-Denis-en-Val",
      "Saint-Hilaire-Saint-Mesmin",
      "Saint-Jean-de-Braye",
      "Saint-Jean-de-la-Ruelle",
      "Saint-Jean-le-Blanc",
      "Saint-Pryvé-Saint-Mesmin",
      "Saran",
      "Semoy",
    ],
    consulteLe: "2026-12-02",
  },
  entreprises: {
    millesime: 2025,
    perimetre: "commune",
    etablissements: 3509,
    salaries: 38524,
    urlTotal:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&where=code_commune%20in%20(%2245234%22)",
    urlSecteurs:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=secteur_na17%2C%20sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&group_by=secteur_na17&order_by=e%20desc&where=code_commune%20in%20(%2245234%22)&limit=20",
    source:
      "Urssaf, établissements employeurs et effectifs salariés du secteur privé, par commune et APE (au 31/12/2025)",
    consulteLe: "2026-12-02",
    secteurs: [
      {
        code: "MN",
        libelle: "Activités scientifiques, techniques et services administratifs",
        etablissements: 711,
        salaries: 10290,
      },
      {
        code: "GZ",
        libelle: "Commerce",
        etablissements: 620,
        salaries: 3873,
      },
      {
        code: "RU",
        libelle: "Autres activités de services",
        etablissements: 493,
        salaries: 2265,
      },
      {
        code: "OQ",
        libelle: "Administration, enseignement, santé et action sociale (part privée)",
        etablissements: 434,
        salaries: 7145,
      },
      {
        code: "IZ",
        libelle: "Hébergement et restauration",
        etablissements: 402,
        salaries: 2716,
      },
      {
        code: "KZ",
        libelle: "Activités financières et d'assurance",
        etablissements: 203,
        salaries: 3170,
      },
    ],
    infoCom: {
      etablissements: 150,
      salaries: 2315,
    },
    extras: {
      transports: {
        etablissements: 100,
        salaries: 1548,
      },
      agroalimentaire: {
        etablissements: 58,
        salaries: 499,
      },
    },
  },
  institutions: [
    {
      nom: "Université d’Orléans",
      categorie: "universite",
      url: "https://www.univ-orleans.fr/",
      role: "université orléanaise et ses composantes",
      consulteLe: "2026-12-02",
    },
    {
      nom: "Polytech Orléans",
      categorie: "ecole",
      url: "https://www.univ-orleans.fr/fr/polytech",
      role: "école d’ingénieurs de l’université, membre du réseau Polytech",
      consulteLe: "2026-12-02",
    },
    {
      nom: "IUT d’Orléans",
      categorie: "ecole",
      url: "https://www.univ-orleans.fr/fr/iut-orleans/",
      role: "institut universitaire de technologie de l’université",
      consulteLe: "2026-12-02",
    },
  ],
  prose: {
    tissu:
      "Ici, la boutique ne mène pas la danse : le relevé orléanais voit les métiers scientifiques, techniques et de soutien prendre la première place. L’Urssaf leur attribue, au dernier jour de 2025, 711 employeurs et 10 290 postes, contre 620 commerces et 3 873 emplois. Les services divers suivent (493), puis la santé, l’enseignement et le social privés (434, pour 7 145 personnes). En additionnant toutes les branches, on arrive à 3 509 maisons employeuses et 38 524 personnes payées. Finance et assurance réunissent 3 170 collaborateurs sur 203 sites, l’information et la communication 2 315 sur 150. Ce profil très tertiaire implique beaucoup d’écrits, de dossiers à relire, de réponses à formuler et de tableaux à tenir.",
    ecosysteme:
      "L’enseignement supérieur orléanais s’appuie notamment sur l’Université d’Orléans, avec deux de ses composantes. Polytech Orléans, membre du réseau des écoles Polytech, accueille des élèves ingénieurs sous statut étudiant ou en apprentissage. L’IUT d’Orléans propose six spécialités, parmi lesquelles la chimie, l’informatique, le génie mécanique et la gestion des entreprises et des administrations. Ces informations viennent des pages de l’établissement, consultées à la date indiquée. Elles ne signifient pas que nous collaborons avec lui, et nous laissons volontairement de côté les entreprises privées de la ville.",
    zone: "La ville-centre loge 116 357 des 297 350 personnes vivant dans Orléans Métropole, qui associe 22 municipalités. Olivet, Fleury-les-Aubrais, Saran, Saint-Jean-de-Braye ou La Chapelle-Saint-Mesmin sont du nombre. Nous ne disposons d’aucune adresse dans le Loiret : prévoyez chez vous un espace où vos participants pourront s’installer avec leurs ordinateurs. D’abord vient l’observation de vos usages, soit un audit pouvant durer de 2 à 4 h ; ensuite, 4 h de formation, avec un plafond fixé à 15 stagiaires. Tout se prépare à partir du Diagnostic IA gratuit, un appel de 45 minutes sans engagement.",
  },
  faqLocale: [
    {
      q: "Un cabinet de conseil orléanais tire-t-il parti d’une seule journée ?",
      a: "La journée n’a pas vocation à tout transformer. Elle permet de choisir quelques usages, de les essayer sur des documents anonymisés et de fixer des limites. Puisque l’Urssaf range 711 maisons dans cette grande famille, les situations diffèrent beaucoup d’un bureau à l’autre : synthèses de rapports pour l’un, préparation de réunions ou courriers récurrents pour l’autre.",
    },
    {
      q: "Saran, Olivet ou Fleury-les-Aubrais peuvent-elles vous solliciter ?",
      a: "Oui, ces trois communes sont dans la liste des 22 de la métropole. Précisez seulement la rue et le nombre de participants lors de l’appel préparatoire. Si vos salariés sont répartis sur plusieurs sites, regroupez-les au même endroit pour la formation, plafonnée à 15 personnes, afin que chacun puisse être aidé pendant les exercices.",
    },
    {
      q: "À Orléans, les métiers de la finance sont-ils concernés ?",
      a: "Au 31 décembre 2025, l’Urssaf y comptait 203 établissements de finance et d’assurance employant 3 170 salariés. La confidentialité passe avant tout : aucune donnée de client réel n’est copiée dans un outil pendant la journée. Les exercices portent sur des courriers fictifs, des résumés de textes publics et des modèles de réponses que votre responsable conformité peut ensuite relire.",
    },
  ],
};
