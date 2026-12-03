// Fiche locale Nancy : chiffres Urssaf (open.urssaf.fr) et geo.api.gouv.fr relevés le 2026-12-02.
// Aucun chiffre sans source (voir les champs url*) ; la prose ne reprend que ces champs.
import type { FicheLocale } from "./types";

export const FICHE_NANCY: FicheLocale = {
  slug: "nancy",
  nomVille: "Nancy",
  dateFiche: "2026-12-02",
  population: {
    valeur: 103671,
    source: "INSEE, population municipale, via geo.api.gouv.fr",
    url: "https://geo.api.gouv.fr/communes/54395?fields=nom,population,epci",
    consulteLe: "2026-12-02",
  },
  epci: {
    nom: "Métropole du Grand Nancy",
    code: "245400676",
    population: 257066,
    nombreCommunes: 20,
    source: "geo.api.gouv.fr (intercommunalités)",
    url: "https://geo.api.gouv.fr/epcis/245400676/communes?fields=nom,code,population",
    urlPopulation: "https://geo.api.gouv.fr/epcis/245400676?fields=nom,population",
    communes: [
      "Art-sur-Meurthe",
      "Dommartemont",
      "Essey-lès-Nancy",
      "Fléville-devant-Nancy",
      "Heillecourt",
      "Houdemont",
      "Jarville-la-Malgrange",
      "Laneuveville-devant-Nancy",
      "Laxou",
      "Ludres",
      "Malzéville",
      "Maxéville",
      "Nancy",
      "Pulnoy",
      "Saint-Max",
      "Saulxures-lès-Nancy",
      "Seichamps",
      "Tomblaine",
      "Vandœuvre-lès-Nancy",
      "Villers-lès-Nancy",
    ],
    consulteLe: "2026-12-02",
  },
  entreprises: {
    millesime: 2025,
    perimetre: "commune",
    etablissements: 3662,
    salaries: 37233,
    urlTotal:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&where=code_commune%20in%20(%2254395%22)",
    urlSecteurs:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=secteur_na17%2C%20sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&group_by=secteur_na17&order_by=e%20desc&where=code_commune%20in%20(%2254395%22)&limit=20",
    source:
      "Urssaf, établissements employeurs et effectifs salariés du secteur privé, par commune et APE (au 31/12/2025)",
    consulteLe: "2026-12-02",
    secteurs: [
      {
        code: "GZ",
        libelle: "Commerce",
        etablissements: 706,
        salaries: 3917,
      },
      {
        code: "MN",
        libelle: "Activités scientifiques, techniques et services administratifs",
        etablissements: 667,
        salaries: 5919,
      },
      {
        code: "IZ",
        libelle: "Hébergement et restauration",
        etablissements: 546,
        salaries: 3943,
      },
      {
        code: "RU",
        libelle: "Autres activités de services",
        etablissements: 480,
        salaries: 2517,
      },
      {
        code: "OQ",
        libelle: "Administration, enseignement, santé et action sociale (part privée)",
        etablissements: 429,
        salaries: 9041,
      },
      {
        code: "KZ",
        libelle: "Activités financières et d'assurance",
        etablissements: 265,
        salaries: 2807,
      },
    ],
    infoCom: {
      etablissements: 138,
      salaries: 1358,
    },
    extras: {
      transports: {
        etablissements: 59,
        salaries: 3470,
      },
      agroalimentaire: {
        etablissements: 64,
        salaries: 412,
      },
    },
  },
  institutions: [
    {
      nom: "Université de Lorraine",
      categorie: "universite",
      url: "https://www.univ-lorraine.fr/",
      role: "université lorraine, de Nancy à Metz",
      consulteLe: "2026-12-02",
    },
    {
      nom: "Mines Nancy",
      categorie: "ecole",
      url: "https://mines-nancy.univ-lorraine.fr/",
      role: "école d’ingénieurs qui propose aussi masters spécialisés, masters et doctorat",
      consulteLe: "2026-12-02",
    },
    {
      nom: "Polytech Nancy",
      categorie: "ecole",
      url: "https://polytech-nancy.univ-lorraine.fr/",
      role: "école d’ingénieurs de l’université",
      consulteLe: "2026-12-02",
    },
    {
      nom: "ENSAD Nancy",
      categorie: "ecole",
      url: "https://ensad-nancy.eu/",
      role: "école nationale supérieure d’art et de design",
      consulteLe: "2026-12-02",
    },
  ],
  prose: {
    tissu:
      "Dans les relevés de l’Urssaf (31 décembre 2025), Nancy pèse 3 662 employeurs privés (établissements) et 37 233 salariés. Le commerce reste en tête (706 établissements), suivi des services scientifiques et administratifs (667). Particularité nancéienne : l’hébergement-restauration (546 établissements) devance les autres services (480), et la finance-assurance compte 265 établissements pour 2 807 salariés. L’information et la communication réunit 1 358 salariés répartis sur 138 établissements, tandis que les transports en emploient 3 470 dans seulement 59 : un rapport élevé, signe de grosses équipes. Ce relevé reste une photographie de fin d’année : nous n’en tirons aucune tendance et aucune promesse pour votre entreprise.",
    ecosysteme:
      "Nancy est d’abord une ville d’enseignement supérieur : l’Université de Lorraine, Mines Nancy et Polytech Nancy, deux écoles d’ingénieurs, puis l’ENSAD, école nationale supérieure d’art et de design. Mines Nancy propose aussi des masters spécialisés, des masters et un doctorat. Ces quatre établissements sont de simples repères publics, relevés sur leurs pages officielles ; aucun contrat ne nous lie à eux, et nous ne mentionnons aucune entreprise privée ici, pour qu’on ne lise pas cette fiche comme une liste de clients. Les entreprises établies comme les jeunes structures ont leurs propres tâches administratives à alléger.",
    zone: "La Métropole du Grand Nancy réunit 20 communes et 257 066 habitants, dont 103 671 à Nancy. Laxou, Maxéville, Tomblaine et Vandœuvre-lès-Nancy en font partie. Sans local dans l’agglomération, nous travaillons chez le client : le matin, un audit de 2 à 4 h ; l’après-midi, une formation de 4 h pour 15 personnes au plus. C’est le Diagnostic IA gratuit, 45 minutes au téléphone ou en visio, qui arrête l’adresse et la date. Les très petites structures sans service informatique sont les bienvenues autant que les PME plus étoffées.",
  },
  faqLocale: [
    {
      q: "Que pèsent la finance et l’information dans l’emploi nancéien ?",
      a: "L’Urssaf compte 265 établissements d’activités financières et d’assurance pour 2 807 salariés, et 138 établissements d’information et de communication pour 1 358 salariés (31 décembre 2025). Ces ordres de grandeur situent la ville. Ils ne remplacent pas l’examen de vos propres dossiers, qui reste le point de départ de la Journée IA.",
    },
    {
      q: "Une société de Laxou ou de Maxéville peut-elle réserver ?",
      a: "Oui, comme dans chacune des 20 communes de la métropole. Il n’existe pas de bureau Axion-IA à Nancy : audit et formation ont lieu dans vos locaux, avec 15 personnes au maximum pour la formation. Adresse et date sont décidées pendant le Diagnostic IA gratuit, avant toute réservation de la journée.",
    },
    {
      q: "Quels repères universitaires et artistiques publics existent autour de Nancy ?",
      a: "L’Université de Lorraine, Mines Nancy, Polytech Nancy et l’ENSAD, école d’art et de design. Ce sont des repères institutionnels, pas des partenaires : aucune adhésion, aucune entreprise privée citée. Les liens vers les sites officiels figurent en bas de page, chacun daté du jour où nous l’avons consulté. Aucune statistique de cette page n’est tirée d’une autre source que l’Urssaf et geo.api.gouv.fr.",
    },
  ],
  identite: {
    consulteLe: "2026-12-03",
    paragraphes: [
      {
        texte:
          "La place Stanislas, la place de la Carrière et la place d’Alliance forment un seul bien inscrit au patrimoine mondial de l’UNESCO depuis 1983. Dans la même ville, l’Art nouveau porte un nom propre : l’École de Nancy, association créée en 1901 dont Émile Gallé fut le premier président. Le musée qui reprend ce nom a ouvert ses portes au public le 26 juin 1964 ; il rappelle ce que peut devenir un artisanat d’art quand ses ateliers s’organisent ensemble.",
        sources: [
          "https://whc.unesco.org/ES/list/229",
          "https://musee-ecole-de-nancy.nancy.fr/en/art-nouveau/the-ecole-de-nancy",
          "https://musee-ecole-de-nancy.nancy.fr/en/the-museum",
        ],
      },
      {
        texte:
          "La Bergamote de Nancy (IGP) est un bonbon dur, carré et ambré, fait uniquement de sucre, de sirop de glucose et d’essence naturelle de bergamote ; l’INAO la présente comme la première confiserie française à avoir reçu l’IGP, en 1996. En décembre, la ville se tourne vers saint Nicolas, que René II fit patron de la Lorraine après la bataille de Nancy de 1477 : le ministère de la Culture consacre une fiche d’inventaire du patrimoine culturel immatériel à ces fêtes, que la Ville coordonne.",
        sources: [
          "https://www.inao.gouv.fr/node/5706/printable/pdf",
          "https://extranet.inao.gouv.fr/fichier/3-CDCIGPBergamoteNancyQCOMUE042018.pdf",
          "https://www.culture.gouv.fr/Media/Thematiques/Patrimoine-culturel-immateriel/Files/Fiches-inventaire-du-PCI/Les-fetes-de-Saint-Nicolas-a-Nancy",
        ],
      },
      {
        texte:
          "Aux alentours, à Saint-Nicolas-de-Port, la basilique, chef-d’œuvre du gothique flamboyant du XVIᵉ siècle classé monument historique, doit son origine à René II, qui la fit bâtir après sa victoire sur Charles le Téméraire à la bataille de Nancy, le 5 janvier 1477. À Villers-lès-Nancy, le jardin botanique Jean-Marie Pelt est géré conjointement par la Métropole du Grand Nancy et l’Université de Lorraine.",
        sources: [
          "https://tourisme-meurtheetmoselle.fr/en/accueil/lessentiel/patrimoine/sites-monuments/798000174-basilique-de-saint-nicolas-de-port",
          "https://www.jardinbotaniquedenancy.eu/en/jardin-botanique-jean-marie-pelt/explore/history",
        ],
      },
    ],
  },
};
