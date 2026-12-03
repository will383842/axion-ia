// Fiche locale Roubaix : chiffres Urssaf (open.urssaf.fr) et geo.api.gouv.fr relevés le 2026-12-03.
// Aucun chiffre sans source (voir les champs url*) ; la prose ne reprend que ces champs.
import type { FicheLocale } from "./types";

export const FICHE_ROUBAIX: FicheLocale = {
  slug: "roubaix",
  nomVille: "Roubaix",
  dateFiche: "2026-12-03",
  population: {
    valeur: 98286,
    source: "INSEE, population municipale, via geo.api.gouv.fr",
    url: "https://geo.api.gouv.fr/communes/59512?fields=nom,population,epci",
    consulteLe: "2026-12-03"
  },
  epci: {
    nom: "Métropole Européenne de Lille",
    code: "200093201",
    population: 1195234,
    nombreCommunes: 95,
    source: "geo.api.gouv.fr (intercommunalités)",
    url: "https://geo.api.gouv.fr/epcis/200093201/communes?fields=nom,code,population",
    urlPopulation: "https://geo.api.gouv.fr/epcis/200093201?fields=nom,population",
    communes: [
      "Allennes-les-Marais",
      "Annœullin",
      "Anstaing",
      "Armentières",
      "Aubers",
      "Baisieux",
      "Bauvin",
      "Beaucamps-Ligny",
      "Bois-Grenier",
      "Bondues",
      "Bousbecque",
      "Bouvines",
      "Capinghem",
      "Carnin",
      "Chéreng",
      "Comines",
      "Croix",
      "Deûlémont",
      "Don",
      "Emmerin",
      "Englos",
      "Ennetières-en-Weppes",
      "Erquinghem-Lys",
      "Erquinghem-le-Sec",
      "Escobecques",
      "Faches-Thumesnil",
      "Forest-sur-Marque",
      "Fournes-en-Weppes",
      "Frelinghien",
      "Fretin",
      "Fromelles",
      "Gruson",
      "Hallennes-lez-Haubourdin",
      "Halluin",
      "Hantay",
      "Haubourdin",
      "Hem",
      "Herlies",
      "Houplin-Ancoisne",
      "Houplines",
      "Illies",
      "La Bassée",
      "La Chapelle-d'Armentières",
      "La Madeleine",
      "Lambersart",
      "Lannoy",
      "Le Maisnil",
      "Leers",
      "Lesquin",
      "Lezennes",
      "Lille",
      "Linselles",
      "Lompret",
      "Loos",
      "Lys-lez-Lannoy",
      "Marcq-en-Barœul",
      "Marquette-lez-Lille",
      "Marquillies",
      "Mons-en-Barœul",
      "Mouvaux",
      "Neuville-en-Ferrain",
      "Noyelles-lès-Seclin",
      "Provin",
      "Prémesques",
      "Pérenchies",
      "Péronne-en-Mélantois",
      "Quesnoy-sur-Deûle",
      "Radinghem-en-Weppes",
      "Ronchin",
      "Roncq",
      "Roubaix",
      "Sailly-lez-Lannoy",
      "Sainghin-en-Mélantois",
      "Sainghin-en-Weppes",
      "Saint-André-lez-Lille",
      "Salomé",
      "Santes",
      "Seclin",
      "Sequedin",
      "Templemars",
      "Toufflers",
      "Tourcoing",
      "Tressin",
      "Vendeville",
      "Verlinghem",
      "Villeneuve-d'Ascq",
      "Wambrechies",
      "Warneton",
      "Wasquehal",
      "Wattignies",
      "Wattrelos",
      "Wavrin",
      "Wervicq-Sud",
      "Wicres",
      "Willems"
    ],
    consulteLe: "2026-12-03"
  },
  entreprises: {
    millesime: 2025,
    perimetre: "commune",
    etablissements: 2124,
    salaries: 22804,
    urlTotal: "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&where=code_commune%20in%20%28%2259512%22%29",
    urlSecteurs: "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=secteur_na17%2C%20sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&group_by=secteur_na17&order_by=e%20desc&where=code_commune%20in%20%28%2259512%22%29&limit=20",
    source: "Urssaf, établissements employeurs et effectifs salariés du secteur privé, par commune et APE (au 31/12/2025)",
    consulteLe: "2026-12-03",
    secteurs: [
      {
        code: "GZ",
        libelle: "Commerce",
        etablissements: 483,
        salaries: 4118
      },
      {
        code: "MN",
        libelle: "Activités scientifiques, techniques et services administratifs",
        etablissements: 318,
        salaries: 3503
      },
      {
        code: "OQ",
        libelle: "Administration, enseignement, santé et action sociale (part privée)",
        etablissements: 259,
        salaries: 5095
      },
      {
        code: "FZ",
        libelle: "Construction",
        etablissements: 200,
        salaries: 1502
      },
      {
        code: "KZ",
        libelle: "Activités financières et d'assurance",
        etablissements: 111,
        salaries: 2468
      },
      {
        code: "JZ",
        libelle: "Information et communication",
        etablissements: 99,
        salaries: 1021
      },
      {
        code: "IZ",
        libelle: "Hébergement et restauration",
        etablissements: 221,
        salaries: 1091
      }
    ],
    infoCom: {
      etablissements: 99,
      salaries: 1021
    },
    extras: {
      transports: {
        etablissements: 52,
        salaries: 525
      },
      agroalimentaire: {
        etablissements: 53,
        salaries: 380
      }
    }
  },
  institutions: [
    {
      nom: "Université de Lille (campus de Roubaix)",
      categorie: "universite",
      url: "https://www.univ-lille.fr/fileadmin/user_upload/presse/20170201_Inauguration-IMMDLEA.pdf",
      role: "université qui dispose d’un campus à Roubaix",
      consulteLe: "2026-12-03"
    },
    {
      nom: "Plaine Images",
      categorie: "zone",
      url: "https://plaine-images.fr/en/about",
      role: "site des industries créatives, sur une ancienne friche de Tourcoing au sein d’un écoquartier entre Tourcoing et Roubaix",
      consulteLe: "2026-12-03"
    },
    {
      nom: "EuraCreative",
      categorie: "pole",
      url: "https://www.euracreative.fr/en/news/euracreative-the-metamorphosis-of-a-territory-dedicated-to-cultural-and-creative-industries/",
      role: "organisme des industries culturelles et créatives, établi à la Plaine Images",
      consulteLe: "2026-12-03"
    }
  ],
  prose: {
    tissu: "Roubaix recense 2 124 établissements employeurs privés et 22 804 salariés (Urssaf, 31 décembre 2025). Le commerce est premier par les établissements (483) et par les salariés dans le secteur marchand (4 118), mais la part privée de l’administration, de l’enseignement, de la santé et de l’action sociale emploie davantage encore : 5 095 personnes. Les services scientifiques et administratifs suivent (318 établissements, 3 503 salariés). La finance et l’assurance, avec 111 établissements, emploient 2 468 personnes, et l’information-communication 1 021 dans 99 établissements.",
    ecosysteme: "La Plaine Images, sur une ancienne friche industrielle de Tourcoing, s’inscrit dans un écoquartier qui s’étend entre Tourcoing et Roubaix ; elle se présente comme un pôle européen des industries créatives. EuraCreative, organisme des industries culturelles et créatives, y a été établi en juillet 2025. L’Université de Lille compte aussi un campus à Roubaix. Ces trois repères sont publics et décrits par leurs propres sites ; nous ne sommes liés à aucun d’eux et ne prétendons pas l’être.",
    zone: "Roubaix est la troisième ville de la Métropole européenne de Lille, qui regroupe 95 communes et 1 195 234 habitants. Tourcoing, Wattrelos, Croix et Hem appartiennent au même territoire : le bassin d’emploi déborde donc largement les limites de la commune. Nous n’avons pas de local dans le Nord. Pour une équipe de 15 personnes au plus, l’audit se tient chez vous le matin et la formation l’après-midi, après un Diagnostic IA gratuit de 45 minutes."
  },
  faqLocale: [
    {
      q: "L’administration et la santé emploient-elles plus que le commerce à Roubaix ?",
      a: "Oui, côté privé : l’Urssaf compte 5 095 salariés dans l’administration, l’enseignement, la santé et l’action sociale, contre 4 118 dans le commerce, qui reste premier par les établissements (483). Ces chiffres datent du 31 décembre 2025. Quel que soit le secteur, la Journée IA part d’un inventaire de vos tâches répétitives."
    },
    {
      q: "Une entreprise de Tourcoing ou de Wattrelos peut-elle réserver une journée ?",
      a: "Oui, ces communes sont comme Roubaix dans la Métropole européenne de Lille, qui compte 95 communes. Nous n’avons ni bureau ni équipe sur place : l’audit et la formation se déroulent chez vous, avec 15 participants au maximum. Le lieu et la date se fixent au cours du Diagnostic IA gratuit de 45 minutes."
    },
    {
      q: "Êtes-vous liés à la Plaine Images ou à EuraCreative ?",
      a: "Non, aucun partenariat ni aucun contrat. La Plaine Images et EuraCreative sont cités uniquement parce que leurs sites décrivent un pôle créatif voisin de Roubaix, à Tourcoing. Une agence, un studio ou un commerce du secteur retrouve les mêmes étapes que les autres : un audit de ses usages, puis une formation construite sur ses documents."
    }
  ]
};
