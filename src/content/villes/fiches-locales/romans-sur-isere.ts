// Fiche locale Romans-sur-Isère : chiffres Urssaf (open.urssaf.fr) et geo.api.gouv.fr relevés le 2026-12-03.
// Aucun chiffre sans source (voir les champs url*) ; la prose ne reprend que ces champs.
import type { FicheLocale } from "./types";

export const FICHE_ROMANS_SUR_ISERE: FicheLocale = {
  slug: "romans-sur-isere",
  nomVille: "Romans-sur-Isère",
  dateFiche: "2026-12-03",
  population: {
    valeur: 33464,
    source: "INSEE, population municipale, via geo.api.gouv.fr",
    url: "https://geo.api.gouv.fr/communes/26281?fields=nom,population,epci",
    consulteLe: "2026-12-03",
  },
  epci: {
    nom: "CA Valence Romans Agglo",
    code: "200068781",
    population: 226240,
    nombreCommunes: 54,
    source: "geo.api.gouv.fr (intercommunalités)",
    url: "https://geo.api.gouv.fr/epcis/200068781/communes?fields=nom,code,population",
    urlPopulation: "https://geo.api.gouv.fr/epcis/200068781?fields=nom,population",
    communes: [
      "Alixan",
      "Barbières",
      "Barcelonne",
      "Beaumont-lès-Valence",
      "Beauregard-Baret",
      "Beauvallon",
      "Bourg-de-Péage",
      "Bourg-lès-Valence",
      "Bésayes",
      "Chabeuil",
      "Charpey",
      "Chatuzange-le-Goubet",
      "Châteaudouble",
      "Châteauneuf-sur-Isère",
      "Châtillon-Saint-Jean",
      "Clérieux",
      "Combovin",
      "Crépol",
      "Eymeux",
      "Geyssans",
      "Granges-les-Beaumont",
      "Génissieux",
      "Hostun",
      "Jaillans",
      "La Baume-Cornillane",
      "La Baume-d'Hostun",
      "Le Chalon",
      "Malissard",
      "Marches",
      "Montmeyran",
      "Montmiral",
      "Montvendre",
      "Montélier",
      "Montéléger",
      "Mours-Saint-Eusèbe",
      "Ourches",
      "Parnans",
      "Peyrins",
      "Peyrus",
      "Portes-lès-Valence",
      "Rochefort-Samson",
      "Romans-sur-Isère",
      "Saint-Bardoux",
      "Saint-Christophe-et-le-Laris",
      "Saint-Laurent-d'Onay",
      "Saint-Marcel-lès-Valence",
      "Saint-Michel-sur-Savasse",
      "Saint-Paul-lès-Romans",
      "Saint-Vincent-la-Commanderie",
      "Triors",
      "Upie",
      "Valence",
      "Valherbasse",
      "Étoile-sur-Rhône",
    ],
    consulteLe: "2026-12-03",
  },
  entreprises: {
    millesime: 2025,
    perimetre: "commune",
    etablissements: 1058,
    salaries: 11035,
    urlTotal:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&where=code_commune%20in%20%28%2226281%22%29",
    urlSecteurs:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=secteur_na17%2C%20sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&group_by=secteur_na17&order_by=e%20desc&where=code_commune%20in%20%28%2226281%22%29&limit=20",
    source:
      "Urssaf, établissements employeurs et effectifs salariés du secteur privé, par commune et APE (au 31/12/2025)",
    consulteLe: "2026-12-03",
    secteurs: [
      {
        code: "GZ",
        libelle: "Commerce",
        etablissements: 307,
        salaries: 1807,
      },
      {
        code: "MN",
        libelle: "Activités scientifiques, techniques et services administratifs",
        etablissements: 139,
        salaries: 1308,
      },
      {
        code: "RU",
        libelle: "Autres activités de services",
        etablissements: 112,
        salaries: 410,
      },
      {
        code: "FZ",
        libelle: "Construction",
        etablissements: 107,
        salaries: 579,
      },
      {
        code: "IZ",
        libelle: "Hébergement et restauration",
        etablissements: 96,
        salaries: 479,
      },
      {
        code: "OQ",
        libelle: "Administration, enseignement, santé et action sociale (part privée)",
        etablissements: 87,
        salaries: 1421,
      },
      {
        code: "C5",
        libelle: "Autres produits industriels",
        etablissements: 48,
        salaries: 2418,
      },
    ],
    infoCom: {
      etablissements: 18,
      salaries: 168,
    },
    extras: {
      transports: {
        etablissements: 22,
        salaries: 414,
      },
      agroalimentaire: {
        etablissements: 28,
        salaries: 1040,
      },
    },
  },
  institutions: [
    {
      nom: "Valence Romans Agglo : développement économique et zones d’activités",
      categorie: "zone",
      url: "https://www.banquedesterritoires.fr/valence-romans-agglo-une-fab-territory-pour-le-developpement-de-leconomie-26",
      role: "agglomération qui gère des zones d’activités ; selon la Banque des Territoires, son économie s’est diversifiée après les délocalisations d’une partie de la production de chaussures dans les années 1980",
      consulteLe: "2026-12-03",
    },
    {
      nom: "Gare de Romans-Bourg-de-Péage",
      categorie: "gare",
      url: "https://www.ter.sncf.com/auvergne-rhone-alpes/se-deplacer/gares/-87761650/",
      role: "gare du centre de Romans-sur-Isère, place Carnot, desservie par des TER",
      consulteLe: "2026-12-03",
    },
    {
      nom: "Gare TGV Valence Rhône-Alpes-Sud",
      categorie: "gare",
      url: "https://www.valence-romans-tourisme.com/en/be-organised/practical-information/how-to-get-to-valence-romans/",
      role: "gare à grande vitesse située à Alixan, dans la zone d’activités Rovaltain",
      consulteLe: "2026-12-03",
    },
  ],
  prose: {
    tissu:
      "L’Urssaf compte 1 058 établissements employeurs privés à Romans-sur-Isère fin 2025, pour 11 035 salariés. Le commerce l’emporte par le nombre d’établissements (307) comme par l’emploi (1 807). Mais les autres produits industriels renversent la lecture : 48 établissements seulement, et pourtant 2 418 salariés, soit le premier effectif de la commune. L’agroalimentaire ajoute 1 040 salariés dans 28 établissements. Les services scientifiques et administratifs (139 établissements) et la construction (107) viennent ensuite : la ville garde un socle industriel que son nombre d’établissements ne laisse pas deviner.",
    ecosysteme:
      "Selon la Banque des Territoires, l’économie de Valence Romans Agglo s’est diversifiée après les délocalisations d’une partie de la production de chaussures dans les années quatre-vingt ; l’agglomération présente encore le cuir comme une filière emblématique, et la Ville range la plasturgie parmi ses activités. L’agglomération gère ses zones d’activités. Côté transports, la gare de Romans-Bourg-de-Péage se trouve place Carnot, et la gare TGV est à Alixan, dans la zone Rovaltain. Ces repères sont publics ; nous n’avons aucun lien avec ces organismes.",
    zone: "Romans-sur-Isère est l’une des 54 communes de Valence Romans Agglo (226 240 habitants), aux côtés de Bourg-de-Péage, Alixan, Chatuzange-le-Goubet, Génissieux, Peyrins et Valence. Sans local dans la Drôme, nous venons chez vous : l’audit occupe de 2 à 4 h, la formation qui suit dure 4 h et réunit 15 participants au maximum ; le tout est préparé par un échange gratuit d’une durée de 45 minutes qui recense vos documents et vos habitudes de travail.",
  },
  faqLocale: [
    {
      q: "Pourquoi l’industrie compte-t-elle autant à Romans-sur-Isère ?",
      a: "Parce que 48 établissements d’autres produits industriels emploient 2 418 salariés selon l’Urssaf (31 décembre 2025), davantage que le commerce (1 807 dans 307 établissements). C’est un constat chiffré, pas un cas d’usage : un atelier, un magasin ou un bureau d’études partent chacun de leurs propres tâches répétitives lors de la Journée IA.",
    },
    {
      q: "Une entreprise de Bourg-de-Péage ou de Valence peut-elle réserver ?",
      a: "Oui : Bourg-de-Péage et Valence sont dans la même agglomération de 54 communes. Nous n’avons pas de bureau à Romans-sur-Isère : l’intervention a lieu sur votre site, et la formation accueille 15 personnes au plus. Date et adresse sont arrêtées pendant le Diagnostic IA, gratuit et long de 45 minutes, qui précède la réservation.",
    },
    {
      q: "Intervenez-vous dans la filière cuir et chaussure ?",
      a: "Nous n’avons aucun partenariat avec cette filière ni avec l’agglomération, qui la cite parmi ses savoir-faire. Si votre atelier ou votre entreprise relève de ce secteur, l’audit part de vos tâches réelles, comme la gestion des commandes ou les fiches de production, et non d’un modèle préétabli pour la chaussure.",
    },
  ],
  identite: {
    consulteLe: "2026-12-03",
    paragraphes: [
      {
        texte:
          "Romans a fait de la chaussure un métier qui s’expose. Le musée international de la Chaussure, installé depuis 1971 dans l’ancien couvent de la Visitation, conserve 16 500 pièces de l’Antiquité à nos jours et la plus grande collection André Perugia au monde. Des chaussures géantes d’environ 2 m, inspirées de modèles du musée, jalonnent un parcours commercial en ville.",
        sources: [
          "https://www.ladrometourisme.com/en/cards/the-shoe-museum/",
          "https://www.ladrometourisme.com/en/fiches/circuit-balade-autour-de-11-chaussures-geantes-en-ville/",
          "https://www.culture.gouv.fr/thematiques/musees/Les-musees-en-France/les-collections-des-musees-de-france/decouvrir-les-collections/collection-victor-guillen",
          "https://batashoemuseum.ca/exhibitions/perugia/",
        ],
      },
      {
        texte:
          "L’autre repère est plus ancien : la collégiale Saint-Barnard. D’après la base Mérimée du ministère de la Culture, un monastère est fondé à cet endroit en 838 par l’archevêque de Vienne, et l’église figure sur la liste des monuments historiques de 1840.",
        sources: [
          "https://pop.culture.gouv.fr/notice/merimee/PA00117029",
          "https://www.valence-romans-tourisme.com/en/catalog/detail/la-collegiale-saint-barnard-118090/",
        ],
      },
    ],
  },
};
