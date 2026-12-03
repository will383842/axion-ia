// Fiche locale Strasbourg : chiffres Urssaf (open.urssaf.fr) et geo.api.gouv.fr relevés le 2026-11-18 ; institutions et textes revus le 2026-12-02.
// Aucun chiffre sans source (voir les champs url*) ; la prose ne reprend que ces champs.
import type { FicheLocale } from "./types";

export const FICHE_STRASBOURG: FicheLocale = {
  slug: "strasbourg",
  nomVille: "Strasbourg",
  dateFiche: "2026-12-02",
  population: {
    valeur: 293771,
    source: "INSEE, population municipale, via geo.api.gouv.fr",
    url: "https://geo.api.gouv.fr/communes/67482?fields=nom,population,epci",
    consulteLe: "2026-11-18",
  },
  epci: {
    nom: "Eurométropole de Strasbourg",
    code: "246700488",
    population: 517386,
    nombreCommunes: 33,
    source: "geo.api.gouv.fr (intercommunalités)",
    url: "https://geo.api.gouv.fr/epcis/246700488/communes?fields=nom,code,population",
    urlPopulation: "https://geo.api.gouv.fr/epcis/246700488?fields=nom,population",
    communes: [
      "Achenheim",
      "Bischheim",
      "Blaesheim",
      "Breuschwickersheim",
      "Eckbolsheim",
      "Eckwersheim",
      "Entzheim",
      "Eschau",
      "Fegersheim",
      "Geispolsheim",
      "Hangenbieten",
      "Hœnheim",
      "Holtzheim",
      "Illkirch-Graffenstaden",
      "Kolbsheim",
      "La Wantzenau",
      "Lampertheim",
      "Lingolsheim",
      "Lipsheim",
      "Mittelhausbergen",
      "Mundolsheim",
      "Niederhausbergen",
      "Oberhausbergen",
      "Oberschaeffolsheim",
      "Osthoffen",
      "Ostwald",
      "Plobsheim",
      "Reichstett",
      "Schiltigheim",
      "Souffelweyersheim",
      "Strasbourg",
      "Vendenheim",
      "Wolfisheim",
    ],
    consulteLe: "2026-11-18",
  },
  entreprises: {
    millesime: 2025,
    perimetre: "commune",
    etablissements: 9981,
    salaries: 112618,
    urlTotal:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&where=code_commune%20in%20(%2267482%22)",
    urlSecteurs:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=secteur_na17%2C%20sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&group_by=secteur_na17&order_by=e%20desc&where=code_commune%20in%20(%2267482%22)&limit=20",
    source:
      "Urssaf, établissements employeurs et effectifs salariés du secteur privé, par commune et APE (au 31/12/2025)",
    consulteLe: "2026-11-18",
    secteurs: [
      {
        code: "MN",
        libelle: "Activités scientifiques, techniques et services administratifs",
        etablissements: 1982,
        salaries: 19698,
      },
      {
        code: "GZ",
        libelle: "Commerce",
        etablissements: 1721,
        salaries: 13074,
      },
      {
        code: "OQ",
        libelle: "Administration, enseignement, santé et action sociale (part privée)",
        etablissements: 1383,
        salaries: 24105,
      },
      {
        code: "IZ",
        libelle: "Hébergement et restauration",
        etablissements: 1299,
        salaries: 11931,
      },
    ],
    infoCom: {
      etablissements: 394,
      salaries: 5996,
    },
    extras: {
      transports: {
        etablissements: 4,
        salaries: 409,
      },
      agroalimentaire: {
        etablissements: 191,
        salaries: 2354,
      },
    },
  },
  institutions: [
    {
      nom: "Université de Strasbourg",
      categorie: "universite",
      url: "https://www.unistra.fr/fr",
      role: "université strasbourgeoise",
      consulteLe: "2026-12-02",
    },
    {
      nom: "Aéroport de Strasbourg",
      categorie: "aeroport",
      url: "https://www.strasbourg.aeroport.fr/",
      role: "aéroport de la métropole",
      consulteLe: "2026-12-02",
    },
    {
      nom: "INSA Strasbourg",
      categorie: "ecole",
      url: "https://www.insa-strasbourg.fr/fr/",
      role: "école publique d’ingénieurs et d’architectes",
      consulteLe: "2026-12-02",
    },
  ],
  prose: {
    tissu:
      "Strasbourg compte 9 981 établissements employeurs privés et 112 618 salariés au 31 décembre 2025 (Urssaf). Le secteur privé de l’administration, de l’enseignement, de la santé et de l’action sociale y est modeste en établissements (1 383) mais emploie 24 105 salariés, plus que les activités scientifiques, techniques et administratives (19 698 salariés dans 1 982 établissements). Le commerce compte 1 721 établissements, l’hébergement-restauration 1 299 pour 11 931 salariés. L’information et la communication en rassemblent 394, pour 5 996 salariés, et l’agroalimentaire 191, pour 2 354 : une présence discrète mais réelle. Au centre, la Grande-Île, classée à l’Unesco, abrite la Petite France, ancien quartier des tanneurs et des meuniers aux maisons à colombages, tandis que le Christkindelsmärik, marché de Noël installé autour de la cathédrale, rythme chaque mois de décembre.",
    ecosysteme:
      "Trois organismes publics servent de repères. L’Université de Strasbourg, dont le site la place au cœur de Strasbourg et de l’Alsace, avec ses formations et sa recherche. L’INSA Strasbourg, école publique d’ingénieurs et d’architectes. L’aéroport de Strasbourg, qui complète la liste. Côté activité, l’Eurométropole signale des terrains encore disponibles dans ses zones d’activités, dont la Plaine des Bouchers, le Quartier des Deux Rives et le Skyparc, parc d’activités voisin de l’aéroport, à Entzheim. Elle a aussi lancé un Conseil métropolitain de l’économie, qui se réunit chaque trimestre autour de dirigeants et d’experts. Nous n’avons conclu d’accord avec aucun d’eux et ne nommons aucune entreprise ; leurs adresses officielles, relues avant publication, sont reportées en pied de page avec la date de consultation.",
    zone: "L’Eurométropole de Strasbourg réunit 33 communes et 517 386 habitants, dont Schiltigheim, Illkirch-Graffenstaden, Bischheim, Lingolsheim, Ostwald, Hœnheim, Vendenheim et La Wantzenau. Aucun bureau alsacien : la journée se déroule dans une salle de votre entreprise. Une conversation préalable de 45 minutes, gratuite, tranche le jour, le lieu et le nombre de participants. Ensuite, audit de 2 à 4 h, puis formation de 4 h pour 15 personnes au plus.",
  },
  faqLocale: [
    {
      q: "Que pèsent la santé et l’enseignement privés à Strasbourg ?",
      a: "Au 31 décembre 2025, l’Urssaf en dénombre 1 383 établissements, qui emploient 24 105 salariés : c’est la plus forte masse salariale des quatre premiers secteurs, devant les activités scientifiques, techniques et administratives (19 698). Ces structures traitent beaucoup de dossiers, de courriers, de plannings et de comptes rendus ; la journée part des vôtres, sans filière imposée ni vocabulaire à apprendre.",
    },
    {
      q: "Peut-on organiser la journée à Schiltigheim ou à Illkirch-Graffenstaden ?",
      a: "Oui, partout dans l’Eurométropole : ses 33 communes, de Schiltigheim à Wolfisheim, en passant par Bischheim, Ostwald ou Vendenheim. L’audit puis la formation ont lieu chez vous, faute de bureau strasbourgeois. La conversation préalable, gratuite et de 45 minutes, détermine la date et l’adresse ; la formation de l’après-midi accueille jusqu’à 15 personnes, pas davantage.",
    },
    {
      q: "Les 394 établissements du numérique sont-ils les seuls concernés ?",
      a: "Non. L’information et la communication ne représentent que 394 établissements sur 9 981, et 5 996 salariés sur 112 618. Les autres, qu’ils soient dans le commerce, la santé ou l’hébergement-restauration, manipulent aussi des dossiers, des courriels et des devis. La Journée IA se bâtit sur vos documents, pas sur un jargon technique ni sur une pile logicielle imposée.",
    },
  ],
};
