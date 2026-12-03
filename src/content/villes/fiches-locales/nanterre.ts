// Fiche locale Nanterre : chiffres Urssaf (open.urssaf.fr) et geo.api.gouv.fr relevés le 2026-12-03.
// Aucun chiffre sans source (voir les champs url*) ; la prose ne reprend que ces champs.
import type { FicheLocale } from "./types";

export const FICHE_NANTERRE: FicheLocale = {
  slug: "nanterre",
  nomVille: "Nanterre",
  dateFiche: "2026-12-03",
  population: {
    valeur: 97783,
    source: "INSEE, population municipale, via geo.api.gouv.fr",
    url: "https://geo.api.gouv.fr/communes/92050?fields=nom,population,epci",
    consulteLe: "2026-12-03"
  },
  epci: {
    nom: "Métropole du Grand Paris",
    code: "200054781",
    population: 7142540,
    nombreCommunes: 130,
    source: "geo.api.gouv.fr (intercommunalités)",
    url: "https://geo.api.gouv.fr/epcis/200054781/communes?fields=nom,code,population",
    urlPopulation: "https://geo.api.gouv.fr/epcis/200054781?fields=nom,population",
    communes: [
      "Ablon-sur-Seine",
      "Alfortville",
      "Antony",
      "Arcueil",
      "Argenteuil",
      "Asnières-sur-Seine",
      "Athis-Mons",
      "Aubervilliers",
      "Aulnay-sous-Bois",
      "Bagneux",
      "Bagnolet",
      "Bobigny",
      "Bois-Colombes",
      "Boissy-Saint-Léger",
      "Bondy",
      "Bonneuil-sur-Marne",
      "Boulogne-Billancourt",
      "Bourg-la-Reine",
      "Bry-sur-Marne",
      "Cachan",
      "Champigny-sur-Marne",
      "Charenton-le-Pont",
      "Chaville",
      "Chennevières-sur-Marne",
      "Chevilly-Larue",
      "Choisy-le-Roi",
      "Châtenay-Malabry",
      "Châtillon",
      "Clamart",
      "Clichy",
      "Clichy-sous-Bois",
      "Colombes",
      "Coubron",
      "Courbevoie",
      "Créteil",
      "Drancy",
      "Dugny",
      "Fontenay-aux-Roses",
      "Fontenay-sous-Bois",
      "Fresnes",
      "Gagny",
      "Garches",
      "Gennevilliers",
      "Gentilly",
      "Gournay-sur-Marne",
      "Issy-les-Moulineaux",
      "Ivry-sur-Seine",
      "Joinville-le-Pont",
      "Juvisy-sur-Orge",
      "L'Haÿ-les-Roses",
      "L'Île-Saint-Denis",
      "La Courneuve",
      "La Garenne-Colombes",
      "La Queue-en-Brie",
      "Le Blanc-Mesnil",
      "Le Bourget",
      "Le Kremlin-Bicêtre",
      "Le Perreux-sur-Marne",
      "Le Plessis-Robinson",
      "Le Plessis-Trévise",
      "Le Pré-Saint-Gervais",
      "Le Raincy",
      "Les Lilas",
      "Les Pavillons-sous-Bois",
      "Levallois-Perret",
      "Limeil-Brévannes",
      "Livry-Gargan",
      "Maisons-Alfort",
      "Malakoff",
      "Mandres-les-Roses",
      "Marnes-la-Coquette",
      "Marolles-en-Brie",
      "Meudon",
      "Montfermeil",
      "Montreuil",
      "Montrouge",
      "Morangis",
      "Nanterre",
      "Neuilly-Plaisance",
      "Neuilly-sur-Marne",
      "Neuilly-sur-Seine",
      "Nogent-sur-Marne",
      "Noiseau",
      "Noisy-le-Grand",
      "Noisy-le-Sec",
      "Orly",
      "Ormesson-sur-Marne",
      "Pantin",
      "Paray-Vieille-Poste",
      "Paris",
      "Puteaux",
      "Périgny",
      "Romainville",
      "Rosny-sous-Bois",
      "Rueil-Malmaison",
      "Rungis",
      "Saint-Cloud",
      "Saint-Denis",
      "Saint-Mandé",
      "Saint-Maur-des-Fossés",
      "Saint-Maurice",
      "Saint-Ouen-sur-Seine",
      "Santeny",
      "Savigny-sur-Orge",
      "Sceaux",
      "Sevran",
      "Stains",
      "Sucy-en-Brie",
      "Suresnes",
      "Sèvres",
      "Thiais",
      "Tremblay-en-France",
      "Valenton",
      "Vanves",
      "Vaucresson",
      "Vaujours",
      "Ville-d'Avray",
      "Villecresnes",
      "Villejuif",
      "Villemomble",
      "Villeneuve-Saint-Georges",
      "Villeneuve-la-Garenne",
      "Villeneuve-le-Roi",
      "Villepinte",
      "Villetaneuse",
      "Villiers-sur-Marne",
      "Vincennes",
      "Viry-Châtillon",
      "Vitry-sur-Seine",
      "Épinay-sur-Seine"
    ],
    consulteLe: "2026-12-03"
  },
  entreprises: {
    millesime: 2025,
    perimetre: "commune",
    etablissements: 2730,
    salaries: 86191,
    urlTotal: "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&where=code_commune%20in%20%28%2292050%22%29",
    urlSecteurs: "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=secteur_na17%2C%20sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&group_by=secteur_na17&order_by=e%20desc&where=code_commune%20in%20%28%2292050%22%29&limit=20",
    source: "Urssaf, établissements employeurs et effectifs salariés du secteur privé, par commune et APE (au 31/12/2025)",
    consulteLe: "2026-12-03",
    secteurs: [
      {
        code: "MN",
        libelle: "Activités scientifiques, techniques et services administratifs",
        etablissements: 595,
        salaries: 30057
      },
      {
        code: "GZ",
        libelle: "Commerce",
        etablissements: 452,
        salaries: 8612
      },
      {
        code: "FZ",
        libelle: "Construction",
        etablissements: 291,
        salaries: 9183
      },
      {
        code: "IZ",
        libelle: "Hébergement et restauration",
        etablissements: 274,
        salaries: 2623
      },
      {
        code: "JZ",
        libelle: "Information et communication",
        etablissements: 262,
        salaries: 6359
      },
      {
        code: "KZ",
        libelle: "Activités financières et d'assurance",
        etablissements: 117,
        salaries: 12378
      },
      {
        code: "HZ",
        libelle: "Transports",
        etablissements: 134,
        salaries: 4252
      }
    ],
    infoCom: {
      etablissements: 262,
      salaries: 6359
    },
    extras: {
      transports: {
        etablissements: 134,
        salaries: 4252
      },
      agroalimentaire: {
        etablissements: 45,
        salaries: 814
      }
    }
  },
  institutions: [
    {
      nom: "Université Paris Nanterre",
      categorie: "universite",
      url: "https://university.parisnanterre.fr/presentation",
      role: "établissement de formation et de recherche situé avenue de la République, à Nanterre",
      consulteLe: "2026-12-03"
    },
    {
      nom: "Systematic Paris-Region",
      categorie: "pole",
      url: "https://www.systematic-paris-region.org/",
      role: "pôle de compétitivité consacré aux Deep Tech",
      consulteLe: "2026-12-03"
    },
    {
      nom: "CCI Paris Île-de-France",
      categorie: "cci",
      url: "https://www.cci-paris-idf.fr/",
      role: "chambre qui accompagne la création et le développement des entreprises",
      consulteLe: "2026-12-03"
    }
  ],
  prose: {
    tissu: "Nanterre compte 2 730 établissements employeurs privés et 86 191 salariés (Urssaf, 31 décembre 2025). Les services scientifiques, techniques et administratifs pèsent à eux seuls 30 057 salariés dans 595 établissements, plus du tiers de l’emploi privé de la ville. La finance et l’assurance sont peu nombreuses (117 établissements) mais emploient 12 378 personnes. La construction rassemble 9 183 salariés, le commerce 8 612 dans 452 établissements, et l’information-communication 6 359 dans 262. Les transports, avec 134 établissements, en emploient 4 252. À l’inverse, l’hébergement-restauration aligne 274 établissements pour seulement 2 623 salariés : beaucoup de petites structures, peu d’effectifs par adresse.",
    ecosysteme: "L’Université Paris Nanterre, avenue de la République, se présente comme un établissement de formation et de recherche de premier plan en Île-de-France. Autour d’elle, deux repères régionaux : Systematic Paris-Region, pôle de compétitivité consacré aux Deep Tech, et la CCI Paris Île-de-France, chambre qui accompagne les entreprises. Nous n’avons conclu aucun accord avec ces organismes : ils servent à situer le territoire, pas à suggérer une proximité que nous n’avons pas. Pour une équipe nanterrienne, ce sont trois portes d’entrée publiques : se former, rejoindre un réseau d’innovation, ou se faire conseiller sur la création ou le développement de son activité.",
    zone: "Nanterre fait partie des 130 communes de la Métropole du Grand Paris, soit 7 142 540 habitants. Rueil-Malmaison, Puteaux, Courbevoie et Colombes appartiennent à la même intercommunalité, ce qui élargit le bassin d’emploi bien au-delà des limites communales. Nous ne tenons pas de local sur place : l’audit du matin et la formation de l’après-midi, limitée à 15 personnes, se déroulent chez vous. Un Diagnostic IA gratuit de 45 minutes, en amont, recense vos outils et vos tâches répétitives."
  },
  faqLocale: [
    {
      q: "Quel secteur emploie le plus de salariés à Nanterre ?",
      a: "Selon l’Urssaf, les activités scientifiques, techniques et les services administratifs emploient 30 057 salariés dans 595 établissements au 31 décembre 2025, loin devant la finance et l’assurance (12 378). Cela décrit le territoire, pas votre entreprise : la Journée IA part de vos propres tâches, qu’il s’agisse de comptes rendus, de devis ou de suivi de dossiers."
    },
    {
      q: "Une société de Rueil-Malmaison ou de Courbevoie peut-elle réserver une Journée IA ?",
      a: "Oui. Ces communes appartiennent comme Nanterre à la Métropole du Grand Paris, et nous nous déplaçons dans vos locaux, sans bureau sur place. La formation accueille 15 personnes au maximum. La date et le lieu se fixent pendant le Diagnostic IA gratuit de 45 minutes, avant toute réservation de la journée."
    },
    {
      q: "L’université de Nanterre intervient-elle dans vos formations ?",
      a: "Non. Nous n’avons aucun partenariat avec l’Université Paris Nanterre ni avec les organismes régionaux que nous citons. Ils figurent sur cette page comme repères publics du territoire. Nos journées sont animées par notre équipe, auprès des salariés de votre structure, avec des exemples tirés de votre quotidien de travail plutôt que de cas universitaires."
    }
  ]
};
