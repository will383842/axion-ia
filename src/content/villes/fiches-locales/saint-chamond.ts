// Fiche locale Saint-Chamond : chiffres Urssaf (open.urssaf.fr) et geo.api.gouv.fr relevés le 2026-12-03.
// Aucun chiffre sans source (voir les champs url*) ; la prose ne reprend que ces champs.
import type { FicheLocale } from "./types";

export const FICHE_SAINT_CHAMOND: FicheLocale = {
  slug: "saint-chamond",
  nomVille: "Saint-Chamond",
  dateFiche: "2026-12-03",
  population: {
    valeur: 35646,
    source: "INSEE, population municipale, via geo.api.gouv.fr",
    url: "https://geo.api.gouv.fr/communes/42207?fields=nom,population,epci",
    consulteLe: "2026-12-03",
  },
  epci: {
    nom: "Saint-Étienne Métropole",
    code: "244200770",
    population: 408391,
    nombreCommunes: 53,
    source: "geo.api.gouv.fr (intercommunalités)",
    url: "https://geo.api.gouv.fr/epcis/244200770/communes?fields=nom,code,population",
    urlPopulation: "https://geo.api.gouv.fr/epcis/244200770?fields=nom,population",
    communes: [
      "Aboën",
      "Andrézieux-Bouthéon",
      "Caloire",
      "Cellieu",
      "Chagnon",
      "Chambœuf",
      "Le Chambon-Feugerolles",
      "Châteauneuf",
      "Dargoire",
      "Doizieux",
      "L'Étrat",
      "Farnay",
      "Firminy",
      "Fontanès",
      "La Fouillouse",
      "Fraisses",
      "La Gimond",
      "La Grand-Croix",
      "L'Horme",
      "Lorette",
      "Marcenod",
      "Pavezin",
      "La Ricamarie",
      "Rive-de-Gier",
      "Roche-la-Molière",
      "Rozier-Côtes-d'Aurec",
      "Saint-Bonnet-les-Oules",
      "Saint-Chamond",
      "Saint-Christo-en-Jarez",
      "Sainte-Croix-en-Jarez",
      "Saint-Étienne",
      "Saint-Galmier",
      "Saint-Genest-Lerpt",
      "Genilac",
      "Saint-Héand",
      "Saint-Jean-Bonnefonds",
      "Saint-Joseph",
      "Saint-Martin-la-Plaine",
      "Saint-Maurice-en-Gourgois",
      "Saint-Nizier-de-Fornas",
      "Saint-Paul-en-Cornillon",
      "Saint-Paul-en-Jarez",
      "Saint-Priest-en-Jarez",
      "Saint-Romain-en-Jarez",
      "Sorbiers",
      "La Talaudière",
      "Tartaras",
      "La Terrasse-sur-Dorlay",
      "La Tour-en-Jarez",
      "Unieux",
      "Valfleury",
      "La Valla-en-Gier",
      "Villars",
    ],
    consulteLe: "2026-12-03",
  },
  entreprises: {
    millesime: 2025,
    perimetre: "commune",
    etablissements: 865,
    salaries: 7130,
    urlTotal:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&where=code_commune%20in%20%28%2242207%22%29",
    urlSecteurs:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=secteur_na17%2C%20sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&group_by=secteur_na17&order_by=e%20desc&where=code_commune%20in%20%28%2242207%22%29&limit=20",
    source:
      "Urssaf, établissements employeurs et effectifs salariés du secteur privé, par commune et APE (au 31/12/2025)",
    consulteLe: "2026-12-03",
    secteurs: [
      {
        code: "GZ",
        libelle: "Commerce",
        etablissements: 183,
        salaries: 1254,
      },
      {
        code: "MN",
        libelle: "Activités scientifiques, techniques et services administratifs",
        etablissements: 146,
        salaries: 1141,
      },
      {
        code: "FZ",
        libelle: "Construction",
        etablissements: 115,
        salaries: 484,
      },
      {
        code: "RU",
        libelle: "Autres activités de services",
        etablissements: 76,
        salaries: 258,
      },
      {
        code: "OQ",
        libelle: "Administration, enseignement, santé et action sociale (part privée)",
        etablissements: 72,
        salaries: 917,
      },
      {
        code: "KZ",
        libelle: "Activités financières et d'assurance",
        etablissements: 60,
        salaries: 255,
      },
      {
        code: "IZ",
        libelle: "Hébergement et restauration",
        etablissements: 58,
        salaries: 355,
      },
      {
        code: "C5",
        libelle: "Autres produits industriels",
        etablissements: 52,
        salaries: 1391,
      },
    ],
    infoCom: {
      etablissements: 14,
      salaries: 59,
    },
    extras: {
      transports: {
        etablissements: 32,
        salaries: 241,
      },
      agroalimentaire: {
        etablissements: 21,
        salaries: 126,
      },
    },
  },
  institutions: [
    {
      nom: "Mines Saint-Étienne",
      categorie: "ecole",
      url: "https://www.mines-stetienne.fr/",
      role: "grande école d’ingénieurs tournée vers l’industrie et la santé",
      consulteLe: "2026-12-03",
    },
    {
      nom: "Université Jean Monnet",
      categorie: "universite",
      url: "https://www.univ-st-etienne.fr/",
      role: "université stéphanoise",
      consulteLe: "2026-12-03",
    },
    {
      nom: "Cité du design",
      categorie: "ecole",
      url: "https://www.citedudesign.com/",
      role: "lieu de création et de formation au design, adossé à l’école d’art et de design",
      consulteLe: "2026-12-03",
    },
  ],
  prose: {
    tissu:
      "L’Urssaf compte à Saint-Chamond, à fin 2025, 865 employeurs privés et 7 130 salariés. Par le nombre d’établissements, le commerce arrive premier (183), devant les services scientifiques et administratifs (146) et la construction (115). L’emploi dessine une autre carte : 52 établissements classés dans les autres industries rassemblent 1 391 salariés, davantage que les 183 commerces et leurs 1 254 salariés. Les transports pèsent 241 salariés pour 32 établissements, l’agroalimentaire 126 pour 21.",
    ecosysteme:
      "Les repères d’enseignement et de création du bassin se trouvent à Saint-Étienne : l’Université Jean Monnet, l’école d’ingénieurs Mines Saint-Étienne, dont l’industrie et la santé du futur sont les deux piliers, et la Cité du design, au cœur du quartier créatif dont Saint-Étienne Métropole porte le renouvellement. Cette cité a inauguré la Galerie nationale du design dans le bâtiment d’une ancienne manufacture d’armes ; dans le même quartier, le campus Manufacture réunit le Laboratoire Hubert Curien, Télécom Saint-Étienne et l’incubateur Use’In. Nous n’avons pas de lien avec ces organismes.",
    zone: "Dans le bassin du Gier, la zone Stelytec, à Saint-Chamond, est dédiée selon Saint-Étienne Métropole aux activités industrielles, dont la mécanique, la métallurgie et la transformation des matériaux. Sur la friche des anciennes aciéries, un projet de ZAC prévoit de conserver le viaduc. Saint-Chamond est l’une des 53 communes de cette intercommunalité (408 391 habitants), avec Firminy, Rive-de-Gier, L’Horme, La Grand-Croix et Le Chambon-Feugerolles pour voisines. La Journée IA se tient dans vos locaux : 2 à 4 h d’audit, puis 4 h de formation pour 15 personnes au plus. Un entretien gratuit de 45 minutes précède toute réservation.",
  },
  faqLocale: [
    {
      q: "Les industriels de Saint-Chamond pèsent-ils plus que les commerçants ?",
      a: "Pour l’emploi, c’est exact : 52 établissements industriels aux produits variés rassemblent 1 391 salariés, quand 183 commerces en emploient 1 254 (Urssaf, 31 décembre 2025). Le commerce garde la première place par les adresses. Une fonderie, une boutique de la rue ou un bureau de méthodes y trouvent le même point d’entrée : la liste de ce qui se répète chaque semaine.",
    },
    {
      q: "Une entreprise de Rive-de-Gier ou de Firminy peut-elle réserver ?",
      a: "Oui. Rive-de-Gier et Firminy figurent parmi les 53 communes de la métropole stéphanoise, et la demande ne se limite pas à Saint-Chamond. Une salle suffisante pour 15 personnes convient. Jour et adresse se calent ensemble pendant le Diagnostic IA gratuit, avant de réserver.",
    },
    {
      q: "Que dit l’Urssaf des services aux entreprises à Saint-Chamond ?",
      a: "Elles forment le deuxième secteur de la commune : 146 établissements et 1 141 salariés au 31 décembre 2025. Un tel total ne dit rien de vos manques propres. L’audit regarde comment circulent vos devis, vos relances et vos comptes rendus ; l’après-midi, quelques usages choisis ensemble sont essayés sur vos documents, sans présupposé sur la taille de la structure.",
    },
  ],
  identite: {
    consulteLe: "2026-12-03",
    paragraphes: [
      {
        texte:
          "Le ruban a fait la réputation de Saint-Chamond : vers 1767, Jean-Baptiste Dugas y introduit le métier dit « de Zurich », et la fabrique Sirvanton, bâtie en 1848 rue de la République pour l’atelier de cette famille de rubaniers, en reste la vitrine. À Izieux, l’ancienne usine Gillet, fondée en 1861, dont façades et toitures sont inscrites aux monuments historiques depuis 1995, rappelle le travail de teinture lié à cette industrie.",
        sources: [
          "https://saint-chamond.fr/decouvrir-saint-chamond/patrimoine-et-tourisme/la-fabrique-sirvanton/",
          "https://saint-chamond.fr/decouvrir-saint-chamond/patrimoine-et-tourisme/lhotel-dugas-de-chassagny/",
          "https://saint-chamond.fr/decouvrir-saint-chamond/patrimoine-et-tourisme/la-teinturerie-gillet/",
        ],
      },
      {
        texte:
          "Les Forges et Aciéries de la Marine ont fabriqué le char Saint-Chamond, dont les premiers exemplaires sortent en avril 1917 ; au début des années 2000, la fermeture de GIAT a laissé une friche industrielle au cœur de la ville, aujourd’hui reconvertie sous le nom de Novaciéries. Bien plus ancien, l’aqueduc romain du Gier captait l’eau au pied du Pilat, à Saint-Chamond, pour la conduire à Lyon après 86 km de parcours : on sait ici ce qu’est un chantier de longue haleine.",
        sources: [
          "https://saint-chamond.fr/decouvrir-saint-chamond/histoire-de-la-ville/",
          "https://saint-chamond.fr/decouvrir-saint-chamond/patrimoine-et-tourisme/novacieries/",
          "https://saint-chamond.fr/decouvrir-saint-chamond/patrimoine-et-tourisme/laqueduc-romain-du-gier/",
        ],
      },
    ],
  },
};
