// Fiche locale Metz : chiffres Urssaf (open.urssaf.fr) et geo.api.gouv.fr relevés le 2026-12-02.
// Aucun chiffre sans source (voir les champs url*) ; la prose ne reprend que ces champs.
import type { FicheLocale } from "./types";

export const FICHE_METZ: FicheLocale = {
  slug: "metz",
  nomVille: "Metz",
  dateFiche: "2026-12-02",
  population: {
    valeur: 122572,
    source: "INSEE, population municipale, via geo.api.gouv.fr",
    url: "https://geo.api.gouv.fr/communes/57463?fields=nom,population,epci",
    consulteLe: "2026-12-02",
  },
  epci: {
    nom: "Metz Métropole",
    code: "200039865",
    population: 232612,
    nombreCommunes: 46,
    source: "geo.api.gouv.fr (intercommunalités)",
    url: "https://geo.api.gouv.fr/epcis/200039865/communes?fields=nom,code,population",
    urlPopulation: "https://geo.api.gouv.fr/epcis/200039865?fields=nom,population",
    communes: [
      "Amanvillers",
      "Ars-Laquenexy",
      "Ars-sur-Moselle",
      "Augny",
      "Châtel-Saint-Germain",
      "Chesny",
      "Chieulles",
      "Coin-lès-Cuvry",
      "Coin-sur-Seille",
      "Cuvry",
      "Féy",
      "Gravelotte",
      "Jury",
      "Jussy",
      "La Maxe",
      "Laquenexy",
      "Le Ban-Saint-Martin",
      "Lessy",
      "Longeville-lès-Metz",
      "Lorry-lès-Metz",
      "Lorry-Mardigny",
      "Marieulles",
      "Marly",
      "Mécleuves",
      "Metz",
      "Mey",
      "Montigny-lès-Metz",
      "Moulins-lès-Metz",
      "Noisseville",
      "Nouilly",
      "Peltre",
      "Plappeville",
      "Pouilly",
      "Pournoy-la-Chétive",
      "Roncourt",
      "Rozérieulles",
      "Saint-Julien-lès-Metz",
      "Saint-Privat-la-Montagne",
      "Sainte-Ruffine",
      "Saulny",
      "Scy-Chazelles",
      "Vantoux",
      "Vany",
      "Vaux",
      "Vernéville",
      "Woippy",
    ],
    consulteLe: "2026-12-02",
  },
  entreprises: {
    millesime: 2025,
    perimetre: "commune",
    etablissements: 4348,
    salaries: 52782,
    urlTotal:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&where=code_commune%20in%20(%2257463%22)",
    urlSecteurs:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=secteur_na17%2C%20sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&group_by=secteur_na17&order_by=e%20desc&where=code_commune%20in%20(%2257463%22)&limit=20",
    source:
      "Urssaf, établissements employeurs et effectifs salariés du secteur privé, par commune et APE (au 31/12/2025)",
    consulteLe: "2026-12-02",
    secteurs: [
      {
        code: "GZ",
        libelle: "Commerce",
        etablissements: 869,
        salaries: 7402,
      },
      {
        code: "MN",
        libelle: "Activités scientifiques, techniques et services administratifs",
        etablissements: 857,
        salaries: 11957,
      },
      {
        code: "IZ",
        libelle: "Hébergement et restauration",
        etablissements: 537,
        salaries: 4190,
      },
      {
        code: "OQ",
        libelle: "Administration, enseignement, santé et action sociale (part privée)",
        etablissements: 523,
        salaries: 9907,
      },
      {
        code: "RU",
        libelle: "Autres activités de services",
        etablissements: 469,
        salaries: 2374,
      },
    ],
    infoCom: {
      etablissements: 129,
      salaries: 2079,
    },
    extras: {
      transports: {
        etablissements: 7,
        salaries: 929,
      },
      agroalimentaire: {
        etablissements: 63,
        salaries: 703,
      },
    },
  },
  institutions: [
    {
      nom: "Université de Lorraine",
      categorie: "universite",
      url: "https://www.univ-lorraine.fr/",
      role: "université qui distingue un campus métropolitain à Metz",
      consulteLe: "2026-12-02",
    },
    {
      nom: "ENIM",
      categorie: "ecole",
      url: "https://www.enim.univ-lorraine.fr/",
      role: "école nationale d’ingénieurs de Metz, installée sur le campus du technopôle",
      consulteLe: "2026-12-02",
    },
    {
      nom: "CentraleSupélec",
      categorie: "ecole",
      url: "https://www.centralesupelec.fr/",
      role: "école dont le site recense un campus à Metz",
      consulteLe: "2026-12-02",
    },
  ],
  prose: {
    tissu:
      "À Metz, 4 348 employeurs du privé font travailler 52 782 salariés ; la source est l’Urssaf, millésime fin 2025. Le commerce arrive en tête avec 869 établissements, à courte distance du pôle scientifique et technique (857), qui rassemble pourtant 11 957 salariés, soit bien plus que les 7 402 du commerce. Viennent ensuite l’hébergement-restauration (537), le compartiment enseignement-santé-action sociale du privé (523) ; les autres services (469) ferment la marche. Côté industrie, 7 établissements de matériels de transport emploient 929 salariés.",
    ecosysteme:
      "Trois adresses d’enseignement supérieur ressortent à Metz. L’Université de Lorraine distingue sur son site un campus métropolitain messin. L’ENIM, école nationale d’ingénieurs de Metz, est installée sur le campus du technopôle. CentraleSupélec recense lui aussi un campus à Metz parmi ses implantations. Ces informations viennent des pages officielles de chaque école ; aucun lien contractuel n’existe entre elles et nous.",
    zone: "Metz Métropole : 46 communes et 232 612 habitants, d’Amanvillers à Vany, avec Chieulles, Jury, Longeville-lès-Metz, Peltre et Saint-Julien-lès-Metz. L’équipe vient chez vous, au cœur de Metz ou dans une commune voisine, sans adresse messine à rejoindre. Le programme demeure identique pour tous, mais il se calibre sur vos dossiers lors du premier échange gratuit.",
  },
  faqLocale: [
    {
      q: "Metz reste-t-elle une ville industrielle ?",
      a: "L’Urssaf décrit surtout un tissu tertiaire : 869 établissements de commerce, 857 d’activités scientifiques et techniques. L’industrie garde des îlots : 7 établissements de matériels de transport y emploient 929 salariés. Quelle que soit votre branche, la journée s’appuie sur ce que vous faites réellement chaque semaine, pas sur une moyenne messine.",
    },
    {
      q: "Venez-vous à Peltre ou à Longeville-lès-Metz ?",
      a: "Oui : l’intercommunalité messine réunit 46 communes, d’Amanvillers à Vany, et chacune est couverte. Aucun local ne nous appartient à Metz : l’équipe vient jusqu’à vous. Date et adresse sont arrêtées lors d’un premier appel gratuit, 45 minutes, sans réservation obligatoire.",
    },
    {
      q: "Quelles écoles messines sont citées ?",
      a: "L’Université de Lorraine, l’ENIM et CentraleSupélec, qui annoncent chacune un campus ou un site à Metz. Tout provient des pages officielles de chaque établissement, sans partenariat ni conseil de notre part. Leurs liens datés figurent en bas de page : lisez-y directement leurs formations avant de décider quoi que ce soit.",
    },
  ],
  identite: {
    consulteLe: "2026-12-03",
    paragraphes: [
      {
        texte:
          "La cathédrale Saint-Étienne, dont la construction a commencé en 1220, doit son surnom de « lanterne du bon Dieu » à ses 6 500 m² de vitraux, où des verrières médiévales voisinent avec celles de Jacques Villon et de Marc Chagall. Sur la place de la Cathédrale, le marché couvert occupe un édifice que l’évêque avait commandé à Blondel, à la fin du XVIIIᵉ siècle, pour en faire un nouveau palais épiscopal ; le chantier, ouvert en 1785, fut interrompu par la Révolution.",
        sources: [
          "https://www.tourisme-metz.com/en/page/838145823-stained-glass-windows-in-saint-etienne-s-cathedral",
          "https://metz.fr/lieux/lieu-42.php",
          "https://www.tourisme-metz.com/en/page/838140117-covered-market",
          "https://metz.fr/lieux/lieu-983.php",
        ],
      },
      {
        texte:
          "Le Centre Pompidou-Metz, ouvert en mai 2010, s’abrite sous une toiture en charpente de bois à treillis hexagonal, sur un plan hexagonal traversé par trois galeries. Autour de la gare, le quartier impérial date de l’annexion allemande et, selon l’office de tourisme, mêle néo-roman, Art nouveau et Art déco ; la gare de Metz-Ville, de style néo-roman, a été inaugurée le 17 août 1908.",
        sources: [
          "https://www.centrepompidou-metz.fr/en/unique-architecture",
          "https://www.centrepompidou-metz.fr/en/centre-pompidou-metz/architecture",
          "https://metz.fr/lieux/lieu-33.php",
          "https://www.tourisme-metz.com/en/page/838164115-quartier-imperial",
        ],
      },
      {
        texte:
          "L’IGP Mirabelles de Lorraine couvre la Meuse, la Meurthe-et-Moselle, la Moselle et les Vosges, et Metz y consacre ses Fêtes de la Mirabelle depuis 1947. Le vignoble de l’AOC Moselle compte trois secteurs, dont celui de Metz. À Scy-Chazelles, commune de la métropole, Robert Schuman acquit au printemps 1926 la maison de campagne devenue musée, labellisée Maison des Illustres.",
        sources: [
          "https://info.agriculture.gouv.fr/boagri/document_administratif-7f5ea563-b7b3-489d-8e4f-5a12bca7d65b/telechargement",
          "https://metz.fr/fichiers/2026/07/30/Fete_mirabelle_2026_programme_A5_WEB.pdf",
          "https://extranet.inao.gouv.fr/fichier/PNOCDCAOCMoselle.pdf",
          "https://www.inao.gouv.fr/node/5255/printable/pdf",
          "https://www.culture.gouv.fr/content/download/315751/pdf_file/guide_maisons_illustres_Grand-Est_2022.pdf",
          "https://plui.eurometropolemetz.eu/les-communes-de-leurometropole-de-metz",
        ],
      },
    ],
  },
};
