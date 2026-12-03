// Fiche locale Le Havre : chiffres Urssaf (open.urssaf.fr) et geo.api.gouv.fr relevés le 2026-12-02.
// Aucun chiffre sans source (voir les champs url*) ; la prose ne reprend que ces champs.
import type { FicheLocale } from "./types";

export const FICHE_LE_HAVRE: FicheLocale = {
  slug: "le-havre",
  nomVille: "Le Havre",
  dateFiche: "2026-12-02",
  population: {
    valeur: 166687,
    source: "INSEE, population municipale, via geo.api.gouv.fr",
    url: "https://geo.api.gouv.fr/communes/76351?fields=nom,population,epci",
    consulteLe: "2026-12-02",
  },
  epci: {
    nom: "CU Le Havre Seine Métropole",
    code: "200084952",
    population: 267308,
    nombreCommunes: 54,
    source: "geo.api.gouv.fr (intercommunalités)",
    url: "https://geo.api.gouv.fr/epcis/200084952/communes?fields=nom,code,population",
    urlPopulation: "https://geo.api.gouv.fr/epcis/200084952?fields=nom,population",
    communes: [
      "Angerville-l'Orcher",
      "Anglesqueville-l'Esneval",
      "Beaurepaire",
      "Bénouville",
      "Bordeaux-Saint-Clair",
      "Cauville-sur-Mer",
      "Criquetot-l'Esneval",
      "Cuverville",
      "Épouville",
      "Épretot",
      "Étainhus",
      "Étretat",
      "Fongueusemare",
      "Fontaine-la-Mallet",
      "Fontenay",
      "Gainneville",
      "Gommerville",
      "Gonfreville-l'Orcher",
      "Gonneville-la-Mallet",
      "Graimbouville",
      "Harfleur",
      "Hermeville",
      "Heuqueville",
      "La Cerlangue",
      "La Poterie-Cap-d'Antifer",
      "La Remuée",
      "Le Havre",
      "Le Tilleul",
      "Les Trois-Pierres",
      "Manéglise",
      "Mannevillette",
      "Montivilliers",
      "Notre-Dame-du-Bec",
      "Octeville-sur-Mer",
      "Oudalle",
      "Pierrefiques",
      "Rogerville",
      "Rolleville",
      "Sainneville",
      "Saint-Aubin-Routot",
      "Saint-Gilles-de-la-Neuville",
      "Saint-Jouin-Bruneval",
      "Saint-Laurent-de-Brèvedent",
      "Saint-Martin-du-Bec",
      "Saint-Martin-du-Manoir",
      "Saint-Romain-de-Colbosc",
      "Saint-Vigor-d'Ymonville",
      "Saint-Vincent-Cramesnil",
      "Sainte-Adresse",
      "Sainte-Marie-au-Bosc",
      "Sandouville",
      "Turretot",
      "Vergetot",
      "Villainville",
    ],
    consulteLe: "2026-12-02",
  },
  entreprises: {
    millesime: 2025,
    perimetre: "commune",
    etablissements: 4094,
    salaries: 52586,
    urlTotal:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&where=code_commune%20in%20(%2276351%22)",
    urlSecteurs:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=secteur_na17%2C%20sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&group_by=secteur_na17&order_by=e%20desc&where=code_commune%20in%20(%2276351%22)&limit=20",
    source:
      "Urssaf, établissements employeurs et effectifs salariés du secteur privé, par commune et APE (au 31/12/2025)",
    consulteLe: "2026-12-02",
    secteurs: [
      {
        code: "GZ",
        libelle: "Commerce",
        etablissements: 801,
        salaries: 6174,
      },
      {
        code: "MN",
        libelle: "Activités scientifiques, techniques et services administratifs",
        etablissements: 736,
        salaries: 9448,
      },
      {
        code: "IZ",
        libelle: "Hébergement et restauration",
        etablissements: 469,
        salaries: 2753,
      },
      {
        code: "OQ",
        libelle: "Administration, enseignement, santé et action sociale (part privée)",
        etablissements: 469,
        salaries: 8227,
      },
      {
        code: "RU",
        libelle: "Autres activités de services",
        etablissements: 425,
        salaries: 2461,
      },
      {
        code: "HZ",
        libelle: "Transports",
        etablissements: 319,
        salaries: 11327,
      },
    ],
    infoCom: {
      etablissements: 67,
      salaries: 761,
    },
    extras: {
      transports: {
        etablissements: 4,
        salaries: 231,
      },
      agroalimentaire: {
        etablissements: 94,
        salaries: 899,
      },
    },
  },
  institutions: [
    {
      nom: "Université Le Havre Normandie",
      categorie: "universite",
      url: "https://www.univ-lehavre.fr/fr/",
      role: "établissement public d’enseignement supérieur et de recherche, de la littérature aux sciences et techniques",
      consulteLe: "2026-12-02",
    },
    {
      nom: "HAROPA PORT",
      categorie: "zone",
      url: "https://www.haropaport.com/fr",
      role: "port qui se présente comme le premier de France et dessert la vallée de la Seine, du Havre à Rouen jusqu’au Grand Paris",
      consulteLe: "2026-12-02",
    },
    {
      nom: "École nationale supérieure maritime",
      categorie: "ecole",
      url: "https://www.supmaritime.fr/",
      role: "école nationale supérieure maritime, dont l’un des sites est au Havre",
      consulteLe: "2026-12-02",
    },
  ],
  prose: {
    tissu:
      "Au Havre, l’Urssaf comptait fin 2025 52 586 salariés employés dans 4 094 établissements du privé. Le commerce arrive premier par le nombre de structures (801), juste avant le pôle scientifique et technique (736). Le tableau réserve pourtant une surprise : 319 établissements de transports y emploient 11 327 salariés, un effectif supérieur à celui de tout autre poste. L’agroalimentaire (94 établissements) et l’information-communication (67) restent plus discrets.",
    ecosysteme:
      "Trois repères publics situent la ville. L’Université Le Havre Normandie est un établissement public d’enseignement supérieur et de recherche. HAROPA PORT se présente comme le premier port de France et dessert la vallée de la Seine, du Havre à Rouen jusqu’au Grand Paris. L’École nationale supérieure maritime compte un site au Havre. Ces informations viennent de leurs sites officiels ; aucun partenariat ne nous lie à eux.",
    zone: "Le Havre Seine Métropole regroupe, pour 267 308 habitants, 54 communes, de Sainte-Adresse à Rogerville, en passant par Gonneville-la-Mallet et Criquetot-l’Esneval. La Journée IA se déroule dans vos propres murs, que vous soyez installé près du port ou dans une commune rurale de l’agglomération. Nous n’avons aucun bureau havrais : une entreprise du centre-ville et une autre de la périphérie suivent le même programme.",
  },
  faqLocale: [
    {
      q: "Le port pèse-t-il vraiment dans l’emploi havrais ?",
      a: "Dans le tableau de l’Urssaf, oui : 319 établissements de transports emploient 11 327 salariés, soit plus que le commerce (6 174) ou que les activités scientifiques et techniques (9 448). HAROPA PORT se présente, sur son site, comme le premier port de France. La Journée IA part pourtant de vos propres tâches, qu’elles relèvent de la logistique, de la gestion ou de la relation client.",
    },
    {
      q: "Votre équipe se déplace-t-elle dans les communes de l’agglomération havraise ?",
      a: "Oui : 54 communes composent la communauté urbaine, de Sainte-Adresse à Rogerville, et aucune n’est écartée. Il n’existe pas d’adresse havraise de notre côté : c’est l’équipe qui franchit votre porte. Lieu et date se règlent au cours du Diagnostic IA gratuit de 45 minutes, sans engagement. Le déroulé reste celui proposé partout en France.",
    },
    {
      q: "Quels établissements publics sont cités pour Le Havre ?",
      a: "L’Université Le Havre Normandie, HAROPA PORT et l’École nationale supérieure maritime, dont l’un des sites se trouve au Havre. Chaque mention provient de leur site officiel et n’engage ni accord ni recommandation de notre part. Les liens datés sont en bas de page : ouvrez-les pour vérifier ce que chacun propose réellement.",
    },
  ],
  identite: {
    consulteLe: "2026-12-03",
    paragraphes: [
      {
        texte:
          "Le centre du Havre, reconstruit à partir de 1945 sous la direction d’Auguste Perret, est inscrit au patrimoine mondial de l’UNESCO depuis le 15 juillet 2005 et reste le cœur administratif, commercial et culturel de la ville. L’église Saint-Joseph, bâtie de 1951 à 1956, a été conçue en mémoire des civils morts dans les bombardements de 1944 : sa tour-lanterne est le premier édifice que l’on aperçoit depuis la mer.",
        sources: [
          "https://whc.unesco.org/es/list/1181",
          "https://lehavre.fr/sites/default/files/fichier/dossier_candidature_havre_patrimoine_mondial.pdf",
          "https://docomomo.fr/sites/default/files/fiches-batiments/fiche%20Saint-Joseph%202021%20vf.pdf",
        ],
      },
      {
        texte:
          "Le port rythme les journées de bien des entreprises : HAROPA PORT, né de la réunion des ports du Havre, de Rouen et de Paris, se présente comme le premier port à conteneurs de France.",
        sources: [
          "https://www.haropaport.com/en/containers",
          "https://www.haropaport.com/en/our-identity",
        ],
      },
      {
        texte:
          "Le Havre est aussi une ville de café, ancien grand port d’arrivée du grain : la Brûlerie du Havre de Grâce, sous la marque Cafés Charles Danican, y torréfie encore et propose des visites de sa brûlerie familiale.",
        sources: [
          "https://www.lehavre-etretat-tourisme.com/en/fiche/le-havre/brulerie-du-havre-de-grace-cafes-charles-danican_TFON0012NOR076V51ETF7/",
          "https://www.seine-maritime-tourisme.com/en/i-visit/10-key-places/le-havre/what-to-eat-in-le-havre.php",
        ],
      },
    ],
  },
};
