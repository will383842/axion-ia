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
      "Le paradoxe nîmois tient en une comparaison. En nombre d’établissements, le commerce mène très largement : 1 265 établissements de commerce, soit 10 103 salariés dans le relevé Urssaf clos fin 2025. En effectifs pourtant, la part privée de la santé, de l’enseignement et du social passe devant, puisque 580 établissements y emploient 10 877 salariés. Au total, 5 342 employeurs privés font travailler 51 266 personnes. Les métiers scientifiques et administratifs comptent 966 établissements, la rubrique des services divers 538, la restauration et l’hébergement 521. Les transports, avec 134 entreprises, pèsent 3 375 emplois. Beaucoup de petits établissements côtoient ainsi des organisations de soin ou d’action sociale aux équipes plus étoffées.",
    ecosysteme:
      "Nîmes Université se définit comme un acteur du supérieur et de la recherche dans le Gard, avec des cursus allant du design au droit, des lettres aux sciences, sans oublier le sport. L’IUT de Nîmes, composante de l’Université de Montpellier, forme des cadres intermédiaires proches de la vie des entreprises. L’École supérieure des beaux-arts, placée sous la tutelle du ministère de la Culture, prépare aux métiers de l’art et de la création. Aucun partenariat ne nous lie à ces établissements.",
    zone: "On dénombre 151 839 Nîmois sur les 264 025 résidents de l’agglomération Nîmes Métropole, forte de 39 municipalités. On y trouve Marguerittes, Bouillargues, Caissargues, Milhaud, Saint-Gilles ou Manduel. Comme aucun local ne nous appartient dans le Gard, la rencontre a lieu au sein de votre entreprise, association ou cabinet : audit de vos pratiques pour ouvrir la journée (2 à 4 h), formation de 4 h ensuite, ouverte à un maximum de 15 inscrits. Vous pouvez commencer par le Diagnostic IA, gratuit et facultatif : 45 minutes, en visio ou par téléphone, pour préciser le contexte et les contraintes.",
  },
  faqLocale: [
    {
      q: "Une structure de soins ou d’aide à la personne peut-elle s’inscrire ?",
      a: "Oui, avec une précaution : les données de santé ou de personnes vulnérables ne doivent pas être saisies dans des outils grand public. La part privée de ce domaine, avec l’enseignement et le social, représente 10 877 salariés à Nîmes d’après l’Urssaf. La formation travaille donc sur des exemples neutres ou anonymisés : plannings, notes internes, procédures, courriers types, sans aucun dossier nominatif.",
    },
    {
      q: "Les commerçants de Marguerittes ou de Saint-Gilles sont-ils admis ?",
      a: "Ils le sont, au même titre que tous les professionnels domiciliés dans l’une des 39 localités rattachées à Nîmes Métropole. La journée se tient chez vous, dans une pièce assez grande pour le groupe. La formation accueille 15 participants au maximum. Nous demandons surtout que les personnes présentes apportent des exemples de leur travail réel, que ce soit des commandes, des devis ou des annonces.",
    },
    {
      q: "Que faut-il apporter quand on n’a jamais utilisé l’IA ?",
      a: "Rien d’autre que vos habitudes de travail. Notez avant la journée trois ou quatre tâches qui vous coûtent du temps chaque semaine, et rassemblez des modèles de courriers ou de tableaux sans données sensibles. Les exposés théoriques ne servent guère : on part du clavier, on essaie, on corrige, puis chacun repart avec des exemples qu’il a lui-même produits.",
    },
  ],
  identite: {
    consulteLe: "2026-12-03",
    paragraphes: [
      {
        texte:
          "La Maison Carrée a été inscrite au patrimoine mondial de l’UNESCO en 2023, ce qui porte à 51 le nombre de biens français ; le comité a retenu en premier lieu l’état de conservation exceptionnel du temple et son décor très raffiné. La zone tampon englobe l’écusson et le quartier des Jardins de la Fontaine, où la Tour Magne, la plus haute tour de l’enceinte romaine, domine un jardin à la française tracé en 1745 et labellisé « jardin remarquable ».",
        sources: [
          "https://www.culture.gouv.fr/regions/drac-occitanie/Actualites/Actualite-a-la-une/la-maison-carree-de-nimes-inscrite-au-patrimoine-mondial-de-l-unesco",
          "https://www.nimes.fr/fileadmin/mediatheque/maison-carree/presentation-bien/maison-carree-inscrite-unesco.pdf",
          "https://www.tourismegard.com/fr/fiche/patrimoine-culturel/jardins-de-la-fontaine-nimes_TFO6222971/",
        ],
      },
      {
        texte:
          "L’olive de Nîmes est une olive verte entière de la seule variété picholine, en AOP depuis octobre 2014 ; l’huile d’olive de Nîmes, elle aussi AOP, se reconnaît à la prédominance de cette variété, autour de 70 %. Le syndicat des AOC Olive et huile d’olive de Nîmes a son siège au Mas de l’Agriculture, à Nîmes. Autour de la ville, les Costières de Nîmes (AOC) forment une AOC reconnue par l’INAO.",
        sources: [
          "https://www.inao.gouv.fr/fichier/CDCOliveDeNimes2015.pdf",
          "https://www.inao.gouv.fr/node/4819/printable/pdf",
          "https://extranet.inao.gouv.fr/fichier/PNO2026CDCAOPCostieresdeNimes.pdf",
        ],
      },
      {
        texte:
          "Côté activité économique, Nîmes Métropole aménage la ZAC Mitra, sur Saint-Gilles et Garons, conçue pour des activités consommatrices d’espace comme la logistique, mais aussi pour l’industrie, l’artisanat et le tertiaire. À Manduel, la zone Magna Porta couvre 60 hectares, dont 37,8 cessibles, avec à terme 1 814 emplois directs attendus selon le dossier de presse de l’agglomération de novembre 2025.",
        sources: [
          "https://www.nimes-metropole.fr/fileadmin/mediatheque/Developpement-economique/Documentations/Plaquette_MITRA.pdf",
          "https://www.nimes-metropole.fr/fileadmin/user_upload/PLAQUETTE_MITRA_FEVRIER2021.pdf",
          "https://www.nimes-metropole.fr/fileadmin/mediatheque/canm/actualite/2025/novembre/magna-porta-dossier-presse.pdf",
        ],
      },
    ],
  },
};
