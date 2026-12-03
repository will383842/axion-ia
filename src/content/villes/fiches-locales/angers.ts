// Fiche locale Angers : chiffres Urssaf (open.urssaf.fr) et geo.api.gouv.fr relevés le 2026-12-02.
// Aucun chiffre sans source (voir les champs url*) ; la prose ne reprend que ces champs.
import type { FicheLocale } from "./types";

export const FICHE_ANGERS: FicheLocale = {
  slug: "angers",
  nomVille: "Angers",
  dateFiche: "2026-12-02",
  population: {
    valeur: 159022,
    source: "INSEE, population municipale, via geo.api.gouv.fr",
    url: "https://geo.api.gouv.fr/communes/49007?fields=nom,population,epci",
    consulteLe: "2026-12-02",
  },
  epci: {
    nom: "CU Angers Loire Métropole",
    code: "244900015",
    population: 312612,
    nombreCommunes: 29,
    source: "geo.api.gouv.fr (intercommunalités)",
    url: "https://geo.api.gouv.fr/epcis/244900015/communes?fields=nom,code,population",
    urlPopulation: "https://geo.api.gouv.fr/epcis/244900015?fields=nom,population",
    communes: [
      "Angers",
      "Avrillé",
      "Beaucouzé",
      "Béhuard",
      "Bouchemaine",
      "Briollay",
      "Cantenay-Épinard",
      "Écouflant",
      "Écuillé",
      "Feneu",
      "Le Plessis-Grammoire",
      "Les Ponts-de-Cé",
      "Loire-Authion",
      "Longuenée-en-Anjou",
      "Montreuil-Juigné",
      "Mûrs-Erigné",
      "Rives-du-Loir-en-Anjou",
      "Saint-Barthélemy-d'Anjou",
      "Saint-Clément-de-la-Place",
      "Saint-Lambert-la-Potherie",
      "Saint-Léger-de-Linières",
      "Saint-Martin-du-Fouilloux",
      "Sainte-Gemmes-sur-Loire",
      "Sarrigné",
      "Savennières",
      "Soulaines-sur-Aubance",
      "Soulaire-et-Bourg",
      "Trélazé",
      "Verrières-en-Anjou",
    ],
    consulteLe: "2026-12-02",
  },
  entreprises: {
    millesime: 2025,
    perimetre: "commune",
    etablissements: 4602,
    salaries: 54105,
    urlTotal:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&where=code_commune%20in%20(%2249007%22)",
    urlSecteurs:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=secteur_na17%2C%20sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&group_by=secteur_na17&order_by=e%20desc&where=code_commune%20in%20(%2249007%22)&limit=20",
    source:
      "Urssaf, établissements employeurs et effectifs salariés du secteur privé, par commune et APE (au 31/12/2025)",
    consulteLe: "2026-12-02",
    secteurs: [
      {
        code: "MN",
        libelle: "Activités scientifiques, techniques et services administratifs",
        etablissements: 951,
        salaries: 11130,
      },
      {
        code: "GZ",
        libelle: "Commerce",
        etablissements: 890,
        salaries: 7568,
      },
      {
        code: "RU",
        libelle: "Autres activités de services",
        etablissements: 655,
        salaries: 3345,
      },
      {
        code: "OQ",
        libelle: "Administration, enseignement, santé et action sociale (part privée)",
        etablissements: 575,
        salaries: 14704,
      },
    ],
    infoCom: {
      etablissements: 166,
      salaries: 2092,
    },
    extras: {
      transports: {
        etablissements: 3,
        salaries: 27,
      },
      agroalimentaire: {
        etablissements: 105,
        salaries: 804,
      },
    },
  },
  institutions: [
    {
      nom: "Université d’Angers",
      categorie: "universite",
      url: "https://www.univ-angers.fr/fr/index.html",
      role: "université angevine",
      consulteLe: "2026-12-02",
    },
    {
      nom: "Végépolys Valley",
      categorie: "pole",
      url: "https://www.vegepolys-valley.eu/",
      role: "pôle de compétitivité du végétal, entre entreprises, recherche et formation",
      consulteLe: "2026-12-02",
    },
    {
      nom: "ESA",
      categorie: "ecole",
      url: "https://www.groupe-esa.com/",
      role: "école supérieure des agricultures, du BTS à l’école d’ingénieurs, à Angers",
      consulteLe: "2026-12-02",
    },
  ],
  prose: {
    tissu:
      "Angers compte 4 602 établissements employeurs privés et 54 105 salariés au 31 décembre 2025 (Urssaf). Les activités scientifiques et techniques arrivent premières (951), le commerce deuxième (890), les autres services troisièmes (655). Dernier du quatuor, le bloc privé administration-enseignement-santé n’a que 575 établissements mais 14 704 salariés, le plus gros effectif de ces quatre secteurs. L’information et la communication y emploie 2 092 personnes dans 166 établissements.",
    ecosysteme:
      "Le végétal sert de fil conducteur à l’écosystème angevin : Végépolys Valley se décrit comme un pôle de compétitivité du végétal, qui relie entreprises, recherche et formation. L’Université d’Angers et l’ESA, école supérieure des agricultures qui va du BTS à l’école d’ingénieurs, complètent le tableau. Ces trois organismes servent de balises ; aucun n’a conclu d’accord avec nous.",
    zone: "Angers Loire Métropole, communauté urbaine de 29 communes et 312 612 habitants, s’étend d’Avrillé à Bouchemaine, avec Beaucouzé et Béhuard sur le trajet. Nous nous rendons dans la salle de réunion de votre entreprise, en ville ou en périphérie, sans bureau d’attache en Anjou. Un appel de 45 minutes, offert, tranche le lieu, le jour et le nombre de participants.",
  },
  faqLocale: [
    {
      q: "Le végétal apparaît-il dans les chiffres angevins ?",
      a: "Pas sous ce nom : l’Urssaf ne distingue pas cette filière. On lit 4 602 établissements en tout, dont 105 dans l’agroalimentaire, qui emploient 804 salariés. Végépolys Valley, pôle de compétitivité du végétal, est signalé comme repère. Une exploitation horticole, un comptable ou un artisan obtiennent la même journée, construite sur leurs dossiers.",
    },
    {
      q: "Intervenez-vous jusqu’à Avrillé, Beaucouzé ou Bouchemaine ?",
      a: "Oui, partout dans la communauté urbaine, qui rassemble 29 communes. Aucun bureau n’existe en Maine-et-Loire : nous venons dans vos locaux. Le premier appel gratuit de 45 minutes établit le jour et l’adresse, avant que vous ne preniez la moindre décision. Le déroulé reste celui proposé dans toutes les villes de France.",
    },
    {
      q: "Quels organismes servent de repères à Angers ?",
      a: "L’Université d’Angers, l’ESA, école supérieure des agricultures, et Végépolys Valley, pôle du végétal. Leurs sites officiels les décrivent, et c’est tout ce que nous en savons : pas de partenariat entre eux et nous. Les adresses web, avec la date à laquelle nous les avons relues, sont réunies en bas de cette page.",
    },
  ],
  identite: {
    consulteLe: "2026-12-03",
    paragraphes: [
      {
        texte:
          "La tenture de l’Apocalypse, commandée pour Louis Ier d’Anjou et conservée au château d’Angers, a été inscrite au registre Mémoire du monde de l’UNESCO le 18 mai 2023 : un chef-d’œuvre médiéval que la ville montre comme un bien de famille, et qui rythme les visites de clients venus de loin.",
        sources: [
          "https://www.culture.gouv.fr/Regions/DRAC-Pays-de-la-Loire/Vos-actualites/Inscription-au-registre-Memoire-du-monde-de-l-UNESCO-de-la-tenture-de-l-Apocalypse-a-Angers",
          "https://presse.angers.fr/private/uploads/piecesjointes/cp-memoire-du-monde-de-lunesco-0507.pdf",
        ],
      },
      {
        texte:
          "La maison Cointreau est née à Angers, en 1849, d’une affaire de confiseurs et de liqueurs ; sa distillerie, inaugurée en 1972 à Saint-Barthélemy-d’Anjou, commune voisine, reste l’unique lieu de fabrication de Cointreau. Une marque qui s’est bâtie sur la durée, à côté de chez soi, parle à tous les chefs d’entreprise de l’agglomération.",
        sources: [
          "https://www.destination-angers.com/en/tourism/insider-tips/wine-food-breaks-angers/cointreau-in-angers-visit-an-iconic-distillery-part-of-angers-heritage/",
          "https://www.cointreau.com/us/en/la-maison/history",
        ],
      },
      {
        texte:
          "L’ardoise a longtemps fait travailler l’agglomération : à Trélazé, commune voisine, le dernier site d’extraction, celui des Fresnaies, a fermé en 2014, et Angers Loire Métropole a ouvert le Parc des Ardoisières sur les anciennes carrières. Aujourd’hui, le végétal prend le relais côté image : Végépolys Valley, pôle de compétitivité du végétal, a son siège à Angers.",
        sources: [
          "https://presse.angers.fr/private/uploads/piecesjointes/2011-05-05-dp-parc-des-ardoisieres.pdf",
          "https://www.vegepolys-valley.eu/le-pole/qui-sommes-nous/",
        ],
      },
    ],
  },
};
