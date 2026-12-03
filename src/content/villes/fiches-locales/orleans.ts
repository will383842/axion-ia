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
      "À Orléans, le commerce n’arrive pas en tête : les activités scientifiques, techniques et administratives le devancent. L’Urssaf leur attribue, au dernier jour de 2025, 711 établissements employeurs, forts de 10 290 salariés, contre 620 commerces qui occupent 3 873 salariés. Les services divers suivent (493), puis la santé, l’enseignement et le social privés (434, pour 7 145 personnes). En additionnant toutes les branches, on arrive à 3 509 établissements employeurs pour un effectif de 38 524 salariés. Finance et assurance procurent un poste à 3 170 salariés, au sein de 203 établissements ; l’information et la communication en comptent 2 315, répartis dans 150 établissements. Ce profil très tertiaire implique beaucoup d’écrits, de dossiers à relire, de réponses à formuler et de tableaux à tenir.",
    ecosysteme:
      "L’enseignement supérieur orléanais s’appuie notamment sur l’Université d’Orléans, avec deux de ses composantes. Polytech Orléans, membre du réseau des écoles Polytech, accueille des élèves ingénieurs sous statut étudiant ou en apprentissage. L’IUT d’Orléans propose six spécialités, parmi lesquelles la chimie, l’informatique, le génie mécanique et la gestion des entreprises et des administrations. Aucun partenariat ne nous lie à ces établissements.",
    zone: "La ville-centre compte 116 357 des 297 350 personnes vivant dans Orléans Métropole, qui associe 22 municipalités. Olivet, Fleury-les-Aubrais, Saran, Saint-Jean-de-Braye ou La Chapelle-Saint-Mesmin sont du nombre. Nous ne disposons d’aucune adresse dans le Loiret : prévoyez chez vous un espace où vos participants pourront s’installer avec leurs ordinateurs. D’abord vient l’observation de vos usages, soit un audit pouvant durer de 2 à 4 h ; ensuite, 4 h de formation, avec un plafond fixé à 15 stagiaires. Si vous le souhaitez, un Diagnostic IA gratuit et facultatif permet d’en parler avant, lors d’un appel de 45 minutes sans engagement.",
  },
  faqLocale: [
    {
      q: "Un cabinet de conseil orléanais tire-t-il parti d’une seule journée ?",
      a: "La journée n’a pas vocation à tout transformer. Elle permet de choisir quelques usages, de les essayer sur des documents anonymisés et de fixer des limites. Puisque l’Urssaf range 711 établissements employeurs dans cette grande famille, les situations diffèrent beaucoup d’un bureau à l’autre : synthèses de rapports pour l’un, préparation de réunions ou courriers récurrents pour l’autre.",
    },
    {
      q: "Les entreprises de Saran, d’Olivet ou de Fleury-les-Aubrais peuvent-elles réserver ?",
      a: "Oui, ces trois communes sont dans la liste des 22 de la métropole. Précisez seulement la rue et le nombre de participants lors de l’appel préparatoire. Si vos salariés sont répartis sur plusieurs sites, regroupez-les au même endroit pour la formation, plafonnée à 15 personnes, afin que chacun puisse être aidé pendant les exercices.",
    },
    {
      q: "À Orléans, les métiers de la finance sont-ils concernés ?",
      a: "Au 31 décembre 2025, l’Urssaf y comptait 203 établissements de finance et d’assurance employant 3 170 salariés. La confidentialité passe avant tout : aucune donnée de client réel n’est copiée dans un outil pendant la journée. Les exercices portent sur des courriers fictifs, des résumés de textes publics et des modèles de réponses que votre responsable conformité peut ensuite relire.",
    },
  ],
  identite: {
    consulteLe: "2026-12-03",
    paragraphes: [
      {
        texte:
          "Chaque année, Orléans commémore la libération de la ville le 8 mai 1429, après la prise du fort des Tourelles par les troupes de Jeanne d’Arc le 7 mai. L’édition 2026 des Fêtes de Jeanne d’Arc s’est tenue du 29 avril au 10 mai, sur le thème de l’eau, et la remise de l’épée à la jeune Jeanne de l’année a eu lieu dans la cathédrale Sainte-Croix.",
        sources: [
          "https://www.orleans.fr/fileadmin/fete-jeanne-arc/MEDIA/document/fetes_jeanne_arc/2026/FDJA-2026-Programme.pdf",
          "https://www.orleans.fr/fileadmin/orleans/MEDIA/presse/15560-MAIRIE-ORLEANS-FDJA-DossierPresse2026-A4-HD.pdf",
        ],
      },
      {
        texte:
          "Fondée en 1797, la maison Martin-Pouret perpétue le vinaigre d’Orléans ; ses nouveaux ateliers se trouvent à Boigny-sur-Bionne, commune de la métropole, où l’office de tourisme organise des visites guidées. Au Parc floral de la Source, jardin remarquable appartenant à la Ville, l’on découvre au cœur des allées la source du Loiret, résurgence de la Loire.",
        sources: [
          "https://orleans-metropole.fr/fileadmin/orleans-metropole/MEDIA/presse/DOVL-Visite_guidee_Martin_Pouret.pdf",
          "https://www.orleans.fr/fileadmin/news/document/environnement/parcs-jardins/Plaquette_parc_floral_saison_2026.pdf",
          "https://www.culture.gouv.fr/regions/drac-centre-val-de-loire/Nos-secteurs-d-activite/Jardins-Paysages/Jardins-remarquables-en-Centre-Val-de-Loire/Loiret",
        ],
      },
      {
        texte:
          "Orléans Métropole et la communauté de communes de la Beauce-Loirétaine forment ensemble un territoire retenu au programme Territoires d’industrie 2023-2027. Les 20 et 21 mai 2026, le CO’Met a accueilli le congrès Cosm’Innov de Cosmetic Valley, organisé avec la Région et Orléans Métropole : près de 250 chercheurs, industriels et experts de la cosmétique y ont participé.",
        sources: [
          "https://www.prefectures-regions.gouv.fr/centre-val-de-loire/Actualites/Principales/Le-point-sur-le-programme-territoires-d-industrie-en-region-Centre-Val-de-Loire",
          "https://cosmetic-valley.com/en/actualite/thats-wrap-cosminnov-2026",
        ],
      },
    ],
  },
};
