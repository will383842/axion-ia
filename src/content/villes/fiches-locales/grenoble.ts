// Fiche locale Grenoble : chiffres Urssaf (open.urssaf.fr) et geo.api.gouv.fr relevés le 2026-12-03.
// Aucun chiffre sans source (voir les champs url*) ; la prose ne reprend que ces champs.
// Le nom « Grenoble » n'apparaît que dans ce fichier et dans copy/grenoble.ts.
import type { FicheLocale } from "./types";

export const FICHE_GRENOBLE: FicheLocale = {
  slug: "grenoble",
  nomVille: "Grenoble",
  dateFiche: "2026-12-03",
  population: {
    valeur: 156140,
    source: "INSEE, population municipale, via geo.api.gouv.fr",
    url: "https://geo.api.gouv.fr/communes/38185?fields=nom,population,epci",
    consulteLe: "2026-12-03",
  },
  epci: {
    nom: "Grenoble-Alpes-Métropole",
    code: "200040715",
    population: 450608,
    nombreCommunes: 49,
    source: "geo.api.gouv.fr (intercommunalités)",
    url: "https://geo.api.gouv.fr/epcis/200040715/communes?fields=nom,code,population",
    urlPopulation: "https://geo.api.gouv.fr/epcis/200040715?fields=nom,population",
    communes: [
      "Bresson",
      "Brié-et-Angonnes",
      "Champagnier",
      "Champ-sur-Drac",
      "Claix",
      "Corenc",
      "Domène",
      "Échirolles",
      "Eybens",
      "Fontaine",
      "Fontanil-Cornillon",
      "Gières",
      "Grenoble",
      "Le Gua",
      "Herbeys",
      "Jarrie",
      "Meylan",
      "Miribel-Lanchâtre",
      "Montchaboud",
      "Mont-Saint-Martin",
      "Murianette",
      "Notre-Dame-de-Commiers",
      "Notre-Dame-de-Mésage",
      "Noyarey",
      "Poisat",
      "Le Pont-de-Claix",
      "Proveysieux",
      "Quaix-en-Chartreuse",
      "Saint-Barthélemy-de-Séchilienne",
      "Saint-Égrève",
      "Saint-Georges-de-Commiers",
      "Saint-Martin-d'Hères",
      "Saint-Martin-le-Vinoux",
      "Saint-Paul-de-Varces",
      "Saint-Pierre-de-Mésage",
      "Le Sappey-en-Chartreuse",
      "Sarcenas",
      "Sassenage",
      "Séchilienne",
      "Seyssinet-Pariset",
      "Seyssins",
      "La Tronche",
      "Varces-Allières-et-Risset",
      "Vaulnaveys-le-Bas",
      "Vaulnaveys-le-Haut",
      "Venon",
      "Veurey-Voroize",
      "Vif",
      "Vizille",
    ],
    consulteLe: "2026-12-03",
  },
  entreprises: {
    millesime: 2025,
    perimetre: "commune",
    etablissements: 5397,
    salaries: 65458,
    urlTotal:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&where=code_commune%20in%20%28%2238185%22%29",
    urlSecteurs:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=secteur_na17%2C%20sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&group_by=secteur_na17&order_by=e%20desc&where=code_commune%20in%20%28%2238185%22%29&limit=20",
    source:
      "Urssaf, établissements employeurs et effectifs salariés du secteur privé, par commune et APE (au 31/12/2025)",
    consulteLe: "2026-12-03",
    secteurs: [
      {
        code: "MN",
        libelle: "Activités scientifiques, techniques et services administratifs",
        etablissements: 1130,
        salaries: 19844,
      },
      { code: "GZ", libelle: "Commerce", etablissements: 952, salaries: 6863 },
      { code: "IZ", libelle: "Hébergement et restauration", etablissements: 745, salaries: 4148 },
      { code: "RU", libelle: "Autres activités de services", etablissements: 717, salaries: 3141 },
      {
        code: "OQ",
        libelle: "Administration, enseignement, santé et action sociale (part privée)",
        etablissements: 551,
        salaries: 11100,
      },
      { code: "FZ", libelle: "Construction", etablissements: 312, salaries: 1767 },
      {
        code: "C3",
        libelle: "Équipements électriques, électroniques et informatiques",
        etablissements: 36,
        salaries: 5388,
      },
    ],
    infoCom: { etablissements: 268, salaries: 4349 },
    extras: {
      transports: { etablissements: 71, salaries: 1633 },
      agroalimentaire: { etablissements: 107, salaries: 665 },
    },
  },
  institutions: [
    {
      nom: "Grenoble-Alpes-Métropole : zones d’activités",
      categorie: "zone",
      url: "https://www.grenoblealpesmetropole.fr/272-missions.htm",
      role: "intercommunalité compétente pour la création, l’aménagement et la gestion des zones d’activités industrielles, commerciales, tertiaires et artisanales",
      consulteLe: "2026-12-03",
    },
    {
      nom: "Université Grenoble Alpes",
      categorie: "universite",
      url: "https://www.univ-grenoble-alpes.fr/formation/",
      role: "université qui se présente comme un établissement de plus de cinquante mille étudiants, répartis entre plusieurs composantes, écoles et instituts",
      consulteLe: "2026-12-03",
    },
    {
      nom: "Minalogic",
      categorie: "pole",
      url: "https://www.minalogic.com/en/",
      role: "pôle de compétitivité de la transformation numérique en Auvergne-Rhône-Alpes",
      consulteLe: "2026-12-03",
    },
    {
      nom: "Inovallée",
      categorie: "technopole",
      url: "https://www.inovallee.com/en/inovallee-50-ans-dinnovation-en-reseau-pour-une-technopole-pionniere/",
      role: "technopole pionnière installée à Meylan et à Montbonnot-Saint-Martin, sur le territoire de la Métropole et sur celui du Grésivaudan",
      consulteLe: "2026-12-03",
    },
    {
      nom: "EMBL, ESRF et ILL",
      categorie: "technopole",
      url: "https://www.esrf.fr/files/live/sites/www/files/ExternalFiles/Communication/Brochures/commonbrochurefr.pdf",
      role: "trois organismes de recherche européens réunis à Grenoble, présentés ensemble dans une brochure commune",
      consulteLe: "2026-12-03",
    },
  ],
  prose: {
    tissu:
      "Fin 2025, l’Urssaf recense à Grenoble 5 397 établissements employeurs privés et 65 458 salariés. Les services scientifiques, techniques et administratifs arrivent largement en tête (1 130 établissements, 19 844 salariés), devant le commerce (952 établissements, 6 863 salariés). Par les effectifs, l’administration, l’enseignement, la santé et l’action sociale, pour leur part privée, viennent ensuite avec 11 100 salariés. Le détail le plus net est industriel : 36 établissements d’équipements électriques, électroniques et informatiques emploient 5 388 salariés, soit plus que l’hébergement-restauration (4 148). L’information-communication ajoute 4 349 salariés dans 268 établissements. Peu d’adresses pour beaucoup d’équipes : la technologie pèse ici par ses effectifs.",
    ecosysteme:
      "L’Université Grenoble Alpes se présente comme un établissement de plus de cinquante mille étudiants. Minalogic est le pôle de compétitivité de la transformation numérique en Auvergne-Rhône-Alpes. Inovallée, technopole pionnière, s’étend à Meylan et à Montbonnot-Saint-Martin, sur le territoire de la Métropole comme sur celui du Grésivaudan. Côté recherche, l’EMBL, l’ESRF et l’ILL composent un pôle européen, et la Métropole crée, aménage et gère les zones d’activités de son périmètre. Aucun lien de partenariat ne nous unit à ces structures : elles servent de repères, rien de plus.",
    zone: "Grenoble est l’une des 49 communes de Grenoble-Alpes-Métropole (450 608 habitants), aux côtés d’Échirolles, de Saint-Martin-d’Hères, de Fontaine, de Meylan, de Saint-Égrève et de Seyssinet-Pariset. Une entreprise de ce bassin reçoit la Journée IA dans ses propres locaux : de 2 à 4 h d’audit, puis 4 h de formation pour 15 personnes au plus, après un entretien gratuit de 45 minutes pour faire connaissance avec vos outils du quotidien.",
  },
  faqLocale: [
    {
      q: "Pourquoi l’électronique pèse-t-elle autant à Grenoble ?",
      a: "Parce que 36 établissements d’équipements électriques, électroniques et informatiques emploient 5 388 salariés d’après l’Urssaf (31 décembre 2025), plus que l’hébergement-restauration (4 148 salariés dans 745 établissements). Ce constat décrit la ville, pas votre équipe : laboratoire, bureau d’études ou commerce, la Journée IA part des tâches que vos collaborateurs reprennent chaque semaine, comptes rendus, devis ou notices.",
    },
    {
      q: "Une entreprise de Meylan, d’Échirolles ou de Saint-Martin-d’Hères peut-elle réserver ?",
      a: "Oui : ces communes appartiennent à la même métropole de 49 communes, et la demande leur est ouverte comme à celles de Grenoble. La journée se tient chez vous ; la formation accueille 15 personnes au plus. Le Diagnostic IA gratuit, 45 minutes d’échange avant toute réservation, fixe la date et l’adresse.",
    },
    {
      q: "Travaillez-vous avec Minalogic ou l’Université Grenoble Alpes ?",
      a: "Non : aucun partenariat ne nous lie à ces organismes, que nous citons comme repères du territoire. Si votre entreprise gravite autour du numérique, de l’électronique ou de la recherche, l’audit part de vos tâches réelles, comme les notes de projet, le suivi de commandes ou la veille, et non d’un modèle préétabli pour la technologie.",
    },
  ],
  identite: {
    consulteLe: "2026-12-03",
    paragraphes: [
      {
        texte:
          "La noix de Grenoble porte le nom de la ville, mais l’appellation d’origine protégée couvre une aire qui s’étend des monts savoyards aux plaines de la Drôme. Dans le massif voisin, à Voiron, les Pères chartreux ont vieilli leur liqueur dans des caves qui se visitent aujourd’hui : la Chartreuse est une spécialité du pays plus que de la seule ville, et les deux se retrouvent volontiers sur une table.",
        sources: [
          "https://www.inao.gouv.fr/produit/noix-de-grenoble-20004",
          "https://extranet.inao.gouv.fr/fichier/PNODUNoixGrenoble.pdf",
          "https://www.alpes-isere.com/culture/des-histoires-a-raconter/histoire-de-la-liqueur-chartreuse/",
        ],
      },
      {
        texte:
          "Au-dessus des quais, le téléphérique de la Bastille et ses bulles mènent au fort qui domine la ville. Plus bas, la ganterie a fait la réputation de Grenoble au XIXᵉ siècle : le classement des mains en tailles, qui a servi à toute la profession, y a été mis au point par Xavier Jouvin.",
        sources: [
          "https://www.grenoble-tourisme.com/en/catalog/detail/telepherique-de-grenoble-bastille-60029/",
          "https://www.patrimoineaurhalpin.org/2758-ganteries-grenobloises.html?parent_id=41",
          "https://www.grenoblemag.com/article/3158/les-tailles-de-gants-ont-ete-inventees-a-grenoble",
        ],
      },
    ],
  },
};
