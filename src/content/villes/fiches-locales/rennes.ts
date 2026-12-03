// Fiche locale Rennes : chiffres Urssaf (open.urssaf.fr) et geo.api.gouv.fr relevés le 2026-11-18 ; institutions et textes revus le 2026-12-02.
// Aucun chiffre sans source (voir les champs url*) ; la prose ne reprend que ces champs.
import type { FicheLocale } from "./types";

export const FICHE_RENNES: FicheLocale = {
  slug: "rennes",
  nomVille: "Rennes",
  dateFiche: "2026-12-02",
  population: {
    valeur: 230890,
    source: "INSEE, population municipale, via geo.api.gouv.fr",
    url: "https://geo.api.gouv.fr/communes/35238?fields=nom,population,epci",
    consulteLe: "2026-11-18",
  },
  epci: {
    nom: "Rennes Métropole",
    code: "243500139",
    population: 473973,
    nombreCommunes: 43,
    source: "geo.api.gouv.fr (intercommunalités)",
    url: "https://geo.api.gouv.fr/epcis/243500139/communes?fields=nom,code,population",
    urlPopulation: "https://geo.api.gouv.fr/epcis/243500139?fields=nom,population",
    communes: [
      "Acigné",
      "Bécherel",
      "Betton",
      "Bourgbarré",
      "Brécé",
      "Bruz",
      "Cesson-Sévigné",
      "Chantepie",
      "Chartres-de-Bretagne",
      "Chavagne",
      "Chevaigné",
      "Cintré",
      "Clayes",
      "Corps-Nuds",
      "Gévezé",
      "L'Hermitage",
      "La Chapelle-Chaussée",
      "La Chapelle-des-Fougeretz",
      "La Chapelle-Thouarault",
      "Laillé",
      "Langan",
      "Le Rheu",
      "Le Verger",
      "Miniac-sous-Bécherel",
      "Montgermont",
      "Mordelles",
      "Nouvoitou",
      "Noyal-Châtillon-sur-Seiche",
      "Orgères",
      "Pacé",
      "Parthenay-de-Bretagne",
      "Pont-Péan",
      "Rennes",
      "Romillé",
      "Saint-Armel",
      "Saint-Erblon",
      "Saint-Gilles",
      "Saint-Grégoire",
      "Saint-Jacques-de-la-Lande",
      "Saint-Sulpice-la-Forêt",
      "Thorigné-Fouillard",
      "Vern-sur-Seiche",
      "Vezin-le-Coquet",
    ],
    consulteLe: "2026-11-18",
  },
  entreprises: {
    millesime: 2025,
    perimetre: "commune",
    etablissements: 7352,
    salaries: 84956,
    urlTotal:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&where=code_commune%20in%20(%2235238%22)",
    urlSecteurs:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=secteur_na17%2C%20sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&group_by=secteur_na17&order_by=e%20desc&where=code_commune%20in%20(%2235238%22)&limit=20",
    source:
      "Urssaf, établissements employeurs et effectifs salariés du secteur privé, par commune et APE (au 31/12/2025)",
    consulteLe: "2026-11-18",
    secteurs: [
      {
        code: "MN",
        libelle: "Activités scientifiques, techniques et services administratifs",
        etablissements: 1786,
        salaries: 15726,
      },
      {
        code: "GZ",
        libelle: "Commerce",
        etablissements: 1255,
        salaries: 9883,
      },
      {
        code: "RU",
        libelle: "Autres activités de services",
        etablissements: 1074,
        salaries: 6266,
      },
      {
        code: "IZ",
        libelle: "Hébergement et restauration",
        etablissements: 823,
        salaries: 6218,
      },
    ],
    infoCom: {
      etablissements: 408,
      salaries: 8737,
    },
    extras: {
      transports: {
        etablissements: 3,
        salaries: 254,
      },
      agroalimentaire: {
        etablissements: 97,
        salaries: 1489,
      },
    },
  },
  institutions: [
    {
      nom: "Valorial",
      categorie: "pole",
      url: "https://www.pole-valorial.fr/",
      role: "pôle de compétitivité de l’agriculture et de l’agroalimentaire",
      consulteLe: "2026-12-02",
    },
    {
      nom: "Aéroport de Rennes",
      categorie: "aeroport",
      url: "https://www.rennes.aeroport.fr/",
      role: "aéroport de la métropole",
      consulteLe: "2026-12-02",
    },
    {
      nom: "INSA Rennes",
      categorie: "ecole",
      url: "https://www.insa-rennes.fr/",
      role: "école publique d’ingénieurs, en Bretagne",
      consulteLe: "2026-12-02",
    },
  ],
  prose: {
    tissu:
      "À Rennes, l’Urssaf compte 7 352 établissements employeurs privés et 84 956 salariés au 31 décembre 2025. Les activités scientifiques, techniques et administratives dominent avec 1 786 établissements et 15 726 salariés ; le commerce emploie 9 883 personnes dans 1 255 établissements. Les autres services en totalisent 1 074, l’hébergement-restauration 823 pour 6 218 salariés. L’information et la communication, 408 établissements, emploient 8 737 salariés, davantage que l’hébergement-restauration. L’agroalimentaire, 97 établissements, réunit 1 489 salariés. Le samedi matin, le marché des Lices anime la place du même nom ; le Parlement de Bretagne, restauré après son incendie, et les Champs Libres, qui rassemblent bibliothèque, Musée de Bretagne et Espace des sciences, complètent le centre, tandis que les Trans Musicales marquent le début de décembre.",
    ecosysteme:
      "Deux institutions rennaises et un pôle de compétitivité. Valorial, qui met en avant l’innovation durable en agriculture et en agroalimentaire. L’INSA Rennes, école publique d’ingénieurs située en Bretagne, dont le site évoque huit spécialités d’ingénieur et sept laboratoires de recherche. L’aéroport de Rennes, celui de la métropole. Aucun partenariat, aucune entreprise citée : chaque adresse a été relue avant publication et reportée en bas de page avec sa date, afin que vous jugiez sur pièces.",
    zone: "Rennes Métropole compte 43 communes et 473 973 habitants : Cesson-Sévigné, Saint-Grégoire, Bruz, Chantepie, Pacé, Betton, Mordelles, Thorigné-Fouillard et Le Rheu figurent parmi elles. Côté zones d’activités, La Janais, entre Chartres-de-Bretagne, Saint-Jacques-de-la-Lande et Noyal-Châtillon-sur-Seiche, doit s’agrandir pour le Pôle d’excellence industrielle ; à Cesson-Sévigné, la Cyberplace réunit le Pôle d’excellence cyber et un incubateur. Pas de bureau rennais ; la journée se déroule dans vos locaux, au jour et à l’adresse arrêtés pendant le Diagnostic IA, une conversation gratuite de 45 minutes. L’audit occupe de 2 à 4 h, la formation 4 h, pour 15 personnes au plus.",
  },
  faqLocale: [
    {
      q: "Quel poids pour l’agroalimentaire à Rennes ?",
      a: "L’Urssaf recense 97 établissements agroalimentaires, pour 1 489 salariés, sur 7 352 établissements employeurs privés. La filière est donc présente sans dominer : les activités scientifiques et techniques en comptent 1 786. Valorial est cité comme repère public ; une exploitation, une coopérative ou un bureau d’études suivent la même journée, bâtie sur leurs propres dossiers et non sur un exemple venu d’une autre branche.",
    },
    {
      q: "Le déroulé change-t-il à Cesson-Sévigné ou à Saint-Grégoire ?",
      a: "Non. Dans chacune des 43 communes de Rennes Métropole, de Bruz à Pacé, la journée suit le même programme : audit le matin, formation de 4 h l’après-midi, jusqu’à 15 personnes. Aucun bureau rennais ; la journée se tient chez vous. Le Diagnostic IA gratuit fixe la date et l’adresse en 45 minutes.",
    },
    {
      q: "Quels organismes rennais sont cités, et sont-ils vos partenaires ?",
      a: "Valorial, l’INSA Rennes et l’aéroport de Rennes, d’après leurs sites officiels, sans partenariat avec nous. Aucune entreprise n’est nommée. Les liens vers chaque organisme, avec la date à laquelle nous les avons relus, sont en bas de page : ils renseignent mieux que nous sur leurs activités, et vous pouvez les consulter avant de réserver quoi que ce soit.",
    },
  ],
};
