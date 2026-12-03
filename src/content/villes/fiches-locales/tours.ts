// Fiche locale Tours : chiffres Urssaf (open.urssaf.fr) et geo.api.gouv.fr relevés le 2026-12-02.
// Aucun chiffre sans source (voir les champs url*) ; la prose ne reprend que ces champs.
import type { FicheLocale } from "./types";

export const FICHE_TOURS: FicheLocale = {
  slug: "tours",
  nomVille: "Tours",
  dateFiche: "2026-12-02",
  population: {
    valeur: 139259,
    source: "INSEE, population municipale, via geo.api.gouv.fr",
    url: "https://geo.api.gouv.fr/communes/37261?fields=nom,population,epci",
    consulteLe: "2026-12-02",
  },
  epci: {
    nom: "Tours Métropole Val de Loire",
    code: "243700754",
    population: 301339,
    nombreCommunes: 22,
    source: "geo.api.gouv.fr (intercommunalités)",
    url: "https://geo.api.gouv.fr/epcis/243700754/communes?fields=nom,code,population",
    urlPopulation: "https://geo.api.gouv.fr/epcis/243700754?fields=nom,population",
    communes: [
      "Ballan-Miré",
      "Berthenay",
      "Chambray-lès-Tours",
      "Chanceaux-sur-Choisille",
      "Druye",
      "Fondettes",
      "Joué-lès-Tours",
      "La Membrolle-sur-Choisille",
      "La Riche",
      "Luynes",
      "Mettray",
      "Notre-Dame-d'Oé",
      "Parçay-Meslay",
      "Rochecorbon",
      "Saint-Avertin",
      "Saint-Cyr-sur-Loire",
      "Saint-Étienne-de-Chigny",
      "Saint-Genouph",
      "Saint-Pierre-des-Corps",
      "Savonnières",
      "Tours",
      "Villandry",
    ],
    consulteLe: "2026-12-02",
  },
  entreprises: {
    millesime: 2025,
    perimetre: "commune",
    etablissements: 4415,
    salaries: 53941,
    urlTotal:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&where=code_commune%20in%20(%2237261%22)",
    urlSecteurs:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=secteur_na17%2C%20sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&group_by=secteur_na17&order_by=e%20desc&where=code_commune%20in%20(%2237261%22)&limit=20",
    source:
      "Urssaf, établissements employeurs et effectifs salariés du secteur privé, par commune et APE (au 31/12/2025)",
    consulteLe: "2026-12-02",
    secteurs: [
      {
        code: "MN",
        libelle: "Activités scientifiques, techniques et services administratifs",
        etablissements: 908,
        salaries: 10763,
      },
      {
        code: "GZ",
        libelle: "Commerce",
        etablissements: 889,
        salaries: 6928,
      },
      {
        code: "RU",
        libelle: "Autres activités de services",
        etablissements: 571,
        salaries: 2820,
      },
      {
        code: "IZ",
        libelle: "Hébergement et restauration",
        etablissements: 561,
        salaries: 4253,
      },
      {
        code: "OQ",
        libelle: "Administration, enseignement, santé et action sociale (part privée)",
        etablissements: 472,
        salaries: 9792,
      },
    ],
    infoCom: {
      etablissements: 195,
      salaries: 3709,
    },
    extras: {
      transports: {
        etablissements: 0,
        salaries: 0,
      },
      agroalimentaire: {
        etablissements: 63,
        salaries: 407,
      },
    },
  },
  institutions: [
    {
      nom: "Université de Tours",
      categorie: "universite",
      url: "https://www.univ-tours.fr/",
      role: "université publique aux nombreuses composantes, du droit à la médecine",
      consulteLe: "2026-12-02",
    },
    {
      nom: "Polytech Tours",
      categorie: "ecole",
      url: "https://polytech.univ-tours.fr/",
      role: "école d’ingénieurs publique, composante de l’Université de Tours",
      consulteLe: "2026-12-02",
    },
    {
      nom: "Centre d’études supérieures de la Renaissance",
      categorie: "ecole",
      url: "https://cesr.univ-tours.fr/",
      role: "centre d’études supérieures de la Renaissance, rattaché à l’Université de Tours",
      consulteLe: "2026-12-02",
    },
  ],
  prose: {
    tissu:
      "L’Urssaf compte à Tours 4 415 établissements du secteur privé, qui font travailler 53 941 salariés fin 2025. Le haut du classement est serré : pôle scientifique, technique et administratif (908 établissements, 10 763 salariés), commerce (889) et autres services (571). L’hébergement-restauration suit avec 561 établissements, tandis que la santé et l’enseignement privés en réunissent 472 pour 9 792 salariés. L’information et la communication totalise 195 établissements et 3 709 salariés ; l’agroalimentaire, 63.",
    ecosysteme:
      "Le paysage public tourangeau s’organise autour de l’Université de Tours, qui présente sur son site des facultés de droit, de médecine, de pharmacie ou de sciences. Polytech Tours, école d’ingénieurs publique, est l’une de ses composantes. Le Centre d’études supérieures de la Renaissance, tourné vers cette période historique, y est lui aussi rattaché. Cette liste est volontairement courte : elle se limite à ce que les sites officiels permettent de lire, sans partenariat entre ces institutions et nous.",
    zone: "Tours Métropole Val de Loire rassemble 301 339 habitants dans 22 communes : Ballan-Miré, Chanceaux-sur-Choisille, Joué-lès-Tours, Luynes, Parçay-Meslay, Saint-Cyr-sur-Loire, Saint-Pierre-des-Corps, Villandry et leurs voisines. Nous travaillons dans les locaux de l’entreprise, en pleine ville ou à sa périphérie, car notre équipe ne possède aucun point d’accueil en Touraine. L’adresse comme la date se fixent ensemble au premier appel gratuit.",
  },
  faqLocale: [
    {
      q: "Tours est-elle surtout une ville de services ?",
      a: "Les chiffres de l’Urssaf le disent : 908 établissements relèvent des activités scientifiques, techniques et services administratifs, 889 du commerce, et seulement 63 de l’agroalimentaire. Cela ne change pas la méthode, qui reste la même quelle que soit l’activité : décrire vos tâches répétitives, puis les classer par intérêt avant de repartir avec un plan d’usage.",
    },
    {
      q: "Intervenez-vous à Luynes, Villandry ou Saint-Pierre-des-Corps ?",
      a: "Oui : les 22 communes de Tours Métropole Val de Loire sont toutes couvertes, de Ballan-Miré à Villandry. Aucun local tourangeau ne nous appartient ; nous venons dans vos murs. Date et adresse sont décidées au cours d’un entretien gratuit de 45 minutes, sans engagement.",
    },
    {
      q: "Que cite-t-on à Tours comme institutions publiques ?",
      a: "L’Université de Tours, son école d’ingénieurs Polytech Tours et le Centre d’études supérieures de la Renaissance, qui lui est rattaché. Ces mentions reprennent leurs sites officiels, à la date de consultation. Elles ne valent ni partenariat ni conseil de notre part ; les liens en bas de page vous permettent de juger sur pièces.",
    },
  ],
  identite: {
    consulteLe: "2026-12-03",
    paragraphes: [
      {
        texte:
          "À Tours, le Vieux-Tours s’organise autour de la place Plumereau et de ses maisons à pans de bois, où l’on prolonge les soirées. Les Halles de la place Gaston Paillhou remontent à 1864 : la ville y a lancé les premières halles, charpente métallique dessinée par Gustave Guérin d’après celles de Paris, et le mercredi comme le samedi matin, une cinquantaine de producteurs s’installent sur le carreau devant le bâtiment.",
        sources: [
          "https://www.tourainevaldeloire.com/en/discover/towns-and-villages/tours/le-vieux-tours-place-plumereau-historic-districts-that-are-alive-and-kicking/",
          "https://www.tourainevaldeloire.com/en/discover/beautiful-vineyards-beautiful-dishes/the-pleasures-of-the-table/les-halles-de-tours/",
        ],
      },
      {
        texte:
          "Sur la table, les Rillettes de Tours sont une IGP, enregistrée dans l’annexe du règlement (UE) n° 1149/2013. Le nougat de Tours n’a rien d’une confiserie : c’est une pâtisserie sur fond sablé, garnie de compote de fruits, de fruits confits et d’amandes en macaronade, que promeut une Confrérie depuis 1998.",
        sources: [
          "https://www.inao.gouv.fr/node/4664/printable/pdf",
          "https://eur-lex.europa.eu/eli/reg/2013/1149/oj",
          "https://www.tourainevaldeloire.com/en/discover/beautiful-vineyards-beautiful-dishes/the-pleasures-of-the-table/top-local-flavours/nougat-from-tours/",
        ],
      },
      {
        texte:
          "Dans les environs, Vouvray, commune voisine, donne une AOP produite exclusivement à partir de chenin blanc, sur la rive droite de la Loire, en vins secs, demi-secs, moelleux et effervescents. Autre voisine, Villandry, dont le domaine est inscrit au patrimoine mondial depuis 2000, déploie son jardin d’ornement, son potager et son jardin d’eau.",
        sources: [
          "https://www.inao.gouv.fr/en/90th-anniversary-aop-vouvray",
          "https://www.tourainevaldeloire.com/en/offers/chateau-et-jardins-de-villandry-villandry-en-5153245/",
          "https://www.tourainevaldeloire.com/en/activities/rendez-vous-in-the-gardens/a-garden-a-world/villandry-the-emblematic-gardens-of-the-loire-valley/",
        ],
      },
    ],
  },
};
