// Fiche locale Nîmes : chiffres Urssaf (open.urssaf.fr) et geo.api.gouv.fr relevés le 2026-12-02.
// Aucun chiffre sans source (voir les champs url*) ; la prose ne reprend que ces champs.
import type { FicheLocale } from "./types";

export const FICHE_NIMES: FicheLocale = {
  slug: "nimes",
  nomVille: "Nîmes",
  dateFiche: "2026-12-02",
  population: {
    valeur: 151839,
    source: "INSEE, population municipale, via geo.api.gouv.fr",
    url: "https://geo.api.gouv.fr/communes/30189?fields=nom,population,epci",
    consulteLe: "2026-12-02",
  },
  epci: {
    nom: "CA de Nîmes Métropole",
    code: "243000643",
    population: 264025,
    nombreCommunes: 39,
    source: "geo.api.gouv.fr (intercommunalités)",
    url: "https://geo.api.gouv.fr/epcis/243000643/communes?fields=nom,code,population",
    urlPopulation: "https://geo.api.gouv.fr/epcis/243000643?fields=nom,population",
    communes: [
      "Bernis",
      "Bezouce",
      "Bouillargues",
      "Cabrières",
      "Caissargues",
      "Caveirac",
      "Clarensac",
      "Dions",
      "Domessargues",
      "Fons",
      "Gajan",
      "Garons",
      "Générac",
      "La Calmette",
      "La Rouvière",
      "Langlade",
      "Lédenon",
      "Manduel",
      "Marguerittes",
      "Mauressargues",
      "Milhaud",
      "Montagnac",
      "Montignargues",
      "Moulézan",
      "Nîmes",
      "Poulx",
      "Redessan",
      "Rodilhan",
      "Saint-Bauzély",
      "Saint-Chaptes",
      "Saint-Côme-et-Maruéjols",
      "Saint-Dionisy",
      "Saint-Geniès-de-Malgoirès",
      "Saint-Gervasy",
      "Saint-Gilles",
      "Saint-Mamert-du-Gard",
      "Sainte-Anastasie",
      "Sauzet",
      "Sernhac",
    ],
    consulteLe: "2026-12-02",
  },
  entreprises: {
    millesime: 2025,
    perimetre: "commune",
    etablissements: 5342,
    salaries: 51266,
    urlTotal:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&where=code_commune%20in%20(%2230189%22)",
    urlSecteurs:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=secteur_na17%2C%20sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&group_by=secteur_na17&order_by=e%20desc&where=code_commune%20in%20(%2230189%22)&limit=20",
    source:
      "Urssaf, établissements employeurs et effectifs salariés du secteur privé, par commune et APE (au 31/12/2025)",
    consulteLe: "2026-12-02",
    secteurs: [
      {
        code: "GZ",
        libelle: "Commerce",
        etablissements: 1265,
        salaries: 10103,
      },
      {
        code: "MN",
        libelle: "Activités scientifiques, techniques et services administratifs",
        etablissements: 966,
        salaries: 9415,
      },
      {
        code: "OQ",
        libelle: "Administration, enseignement, santé et action sociale (part privée)",
        etablissements: 580,
        salaries: 10877,
      },
      {
        code: "RU",
        libelle: "Autres activités de services",
        etablissements: 538,
        salaries: 2665,
      },
      {
        code: "IZ",
        libelle: "Hébergement et restauration",
        etablissements: 521,
        salaries: 3786,
      },
      {
        code: "FZ",
        libelle: "Construction",
        etablissements: 480,
        salaries: 3524,
      },
    ],
    infoCom: {
      etablissements: 120,
      salaries: 1073,
    },
    extras: {
      transports: {
        etablissements: 134,
        salaries: 3375,
      },
      agroalimentaire: {
        etablissements: 98,
        salaries: 686,
      },
    },
  },
  institutions: [
    {
      nom: "Nîmes Université",
      categorie: "universite",
      url: "https://www.unimes.fr/fr/index.html",
      role: "université pluridisciplinaire du Gard",
      consulteLe: "2026-12-02",
    },
    {
      nom: "IUT de Nîmes",
      categorie: "ecole",
      url: "https://iut-nimes.edu.umontpellier.fr/",
      role: "institut universitaire de technologie rattaché à l’Université de Montpellier",
      consulteLe: "2026-12-02",
    },
    {
      nom: "École supérieure des beaux-arts de Nîmes",
      categorie: "ecole",
      url: "https://esba-nimes.fr/",
      role: "école d’enseignement supérieur des métiers de l’art et de la création",
      consulteLe: "2026-12-02",
    },
  ],
  prose: {
    tissu:
      "Le paradoxe nîmois tient en une comparaison. En nombre d’adresses, le commerce mène très largement : 1 265 vitrines employeuses, soit 10 103 postes dans le relevé Urssaf clos fin 2025. En effectifs pourtant, la part privée de la santé, de l’enseignement et du social passe devant, puisque 580 organismes y rémunèrent 10 877 agents et employés. Au total, 5 342 employeurs privés font travailler 51 266 personnes. Les métiers scientifiques et administratifs comptent 966 établissements, la rubrique des services divers 538, la restauration et l’hébergement 521. Les transports, avec 134 entreprises, pèsent 3 375 emplois. Beaucoup de petites enseignes côtoient ainsi des organisations de soin ou d’action sociale aux équipes plus étoffées.",
    ecosysteme:
      "On peut citer trois établissements d’enseignement après lecture de leurs pages. Nîmes Université se définit comme un acteur du supérieur et de la recherche dans le Gard, avec des cursus allant du design au droit, des lettres aux sciences, sans oublier le sport. L’IUT de Nîmes, composante de l’Université de Montpellier, forme des cadres intermédiaires proches de la vie des entreprises. L’École supérieure des beaux-arts, placée sous la tutelle du ministère de la Culture, prépare aux métiers de l’art et de la création. Leur présence ici ne vaut ni recommandation ni accord, et nulle entreprise privée n’est mentionnée.",
    zone: "On dénombre 151 839 Nîmois sur les 264 025 résidents de l’agglomération Nîmes Métropole, forte de 39 municipalités. On y trouve Marguerittes, Bouillargues, Caissargues, Milhaud, Saint-Gilles ou Manduel. Comme aucun local ne nous appartient dans le Gard, la rencontre a lieu au sein de votre entreprise, association ou cabinet : audit de vos pratiques pour ouvrir la journée (2 à 4 h), formation de 4 h ensuite, ouverte à un maximum de 15 inscrits. Tout rendez-vous s’ouvre sur le Diagnostic IA, entretien offert qui prend 45 minutes et pendant lequel on précise le contexte et les contraintes.",
  },
  faqLocale: [
    {
      q: "Une structure de soins ou d’aide à la personne peut-elle s’inscrire ?",
      a: "Oui, avec une précaution : les données de santé ou de personnes vulnérables ne doivent pas être saisies dans des outils grand public. La part privée de ce domaine, élargie à l’enseignement, représente 10 877 salariés à Nîmes d’après l’Urssaf. La formation travaille donc sur des exemples neutres ou anonymisés : plannings, notes internes, procédures, courriers types, sans aucun dossier nominatif.",
    },
    {
      q: "Les commerçants de Marguerittes ou de Saint-Gilles sont-ils admis ?",
      a: "Ils le sont, au même titre que tous les professionnels domiciliés dans l’une des 39 localités rattachées à Nîmes Métropole. La séance se tient derrière votre comptoir ou dans votre arrière-boutique si la place suffit. Seule la formation est limitée, à 15 participants. Nous demandons surtout que les personnes présentes apportent des exemples de leur travail réel, que ce soit des commandes, des devis ou des annonces.",
    },
    {
      q: "Que faut-il apporter quand on n’a jamais utilisé l’IA ?",
      a: "Rien d’autre que vos habitudes de travail. Notez avant la journée trois ou quatre tâches qui vous coûtent du temps chaque semaine, et rassemblez des modèles de courriers ou de tableaux sans données sensibles. Les exposés théoriques ne servent guère : on part du clavier, on essaie, on corrige, puis chacun repart avec des exemples qu’il a lui-même produits.",
    },
  ],
};
