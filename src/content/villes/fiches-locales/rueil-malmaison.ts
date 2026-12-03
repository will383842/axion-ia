// Fiche locale Rueil-Malmaison : chiffres Urssaf (open.urssaf.fr) et geo.api.gouv.fr relevés le 2026-12-03.
// Aucun chiffre sans source (voir les champs url*) ; la prose ne reprend que ces champs.
import type { FicheLocale } from "./types";

export const FICHE_RUEIL_MALMAISON: FicheLocale = {
  slug: "rueil-malmaison",
  nomVille: "Rueil-Malmaison",
  dateFiche: "2026-12-03",
  population: {
    valeur: 82874,
    source: "INSEE, population municipale, via geo.api.gouv.fr",
    url: "https://geo.api.gouv.fr/communes/92063?fields=nom,population,epci",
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
    etablissements: 2300,
    salaries: 41616,
    urlTotal: "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&where=code_commune%20in%20%28%2292063%22%29",
    urlSecteurs: "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=secteur_na17%2C%20sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&group_by=secteur_na17&order_by=e%20desc&where=code_commune%20in%20%28%2292063%22%29&limit=20",
    source: "Urssaf, établissements employeurs et effectifs salariés du secteur privé, par commune et APE (au 31/12/2025)",
    consulteLe: "2026-12-03",
    secteurs: [
      {
        code: "MN",
        libelle: "Activités scientifiques, techniques et services administratifs",
        etablissements: 594,
        salaries: 11550
      },
      {
        code: "GZ",
        libelle: "Commerce",
        etablissements: 400,
        salaries: 9890
      },
      {
        code: "FZ",
        libelle: "Construction",
        etablissements: 185,
        salaries: 2971
      },
      {
        code: "JZ",
        libelle: "Information et communication",
        etablissements: 207,
        salaries: 1579
      },
      {
        code: "KZ",
        libelle: "Activités financières et d'assurance",
        etablissements: 118,
        salaries: 2577
      },
      {
        code: "OQ",
        libelle: "Administration, enseignement, santé et action sociale (part privée)",
        etablissements: 182,
        salaries: 3157
      },
      {
        code: "IZ",
        libelle: "Hébergement et restauration",
        etablissements: 219,
        salaries: 1815
      },
      {
        code: "C3",
        libelle: "Équipements électriques, électroniques, informatiques",
        etablissements: 13,
        salaries: 2625
      }
    ],
    infoCom: {
      etablissements: 207,
      salaries: 1579
    },
    extras: {
      transports: {
        etablissements: 53,
        salaries: 723
      },
      agroalimentaire: {
        etablissements: 35,
        salaries: 1278
      }
    }
  },
  institutions: [
    {
      nom: "Rueil-sur-Seine",
      categorie: "zone",
      url: "https://lesepl.fr/epl-en-action/la-spl-rueil-malmaison-planche-sur-le-devenir-de-rueil-sur-seine/",
      role: "quartier d’affaires, principal pôle d’emplois de la commune",
      consulteLe: "2026-12-03"
    },
    {
      nom: "Écoquartier de l’Arsenal",
      categorie: "zone",
      url: "https://www.construction21.org/city/fr/arsenal-eco-district-in-rueil-malmaison-en.html",
      role: "zone d’aménagement menée par la SPL Rueil Aménagement dans le cadre d’une concession avec la Ville",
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
    tissu: "Rueil-Malmaison compte 2 300 établissements employeurs privés et 41 616 salariés (Urssaf, 31 décembre 2025). Les services scientifiques, techniques et administratifs sont premiers (594 établissements, 11 550 salariés), suivis du commerce (400 et 9 890). Un détail surprend : 13 établissements d’équipements électriques, électroniques et informatiques emploient 2 625 salariés. La construction pèse 2 971 salariés, la finance et l’assurance 2 577 dans 118 établissements, et l’information-communication 1 579 dans 207. L’hébergement-restauration aligne 219 établissements pour 1 815 salariés. Un tissu de bureaux, de commerce et de quelques sites industriels, où les petites adresses côtoient de grandes équipes.",
    ecosysteme: "Rueil-sur-Seine est présenté comme le principal pôle d’emplois de la commune, et un article de la fédération des entreprises publiques locales rapporte que la SPL Rueil Aménagement, mandatée par la Ville, mène une étude urbaine sur son avenir face au télétravail. L’écoquartier de l’Arsenal, zone d’aménagement menée dans le cadre d’une concession avec la Ville, est le grand projet de renouvellement. La CCI Paris Île-de-France complète ces repères publics ; nous n’y sommes liés par aucun accord. Chacun de ces repères renseigne sur la vie économique locale sans nous engager : nous ne pouvons ni les représenter ni parler en leur nom.",
    zone: "Rueil-Malmaison est l’une des 130 communes de la Métropole du Grand Paris (7 142 540 habitants). Nanterre, Suresnes, Saint-Cloud, Garches et Vaucresson en font partie, de sorte que les sièges et les agences du secteur se répartissent sur plusieurs communes. Sans local sur place, nous intervenons dans vos murs : audit le matin, formation l’après-midi pour 15 personnes au plus, après un Diagnostic IA gratuit de 45 minutes."
  },
  faqLocale: [
    {
      q: "Quel poids ont les services scientifiques et administratifs à Rueil-Malmaison ?",
      a: "Ils sont premiers : l’Urssaf compte 594 établissements et 11 550 salariés au 31 décembre 2025, devant le commerce (400 établissements, 9 890 salariés). Ces chiffres situent la ville ; la Journée IA se construit sur vos tâches répétitives, qu’il s’agisse de rédaction de comptes rendus, de relances ou de préparation de dossiers."
    },
    {
      q: "Une entreprise de Suresnes ou de Saint-Cloud peut-elle réserver ?",
      a: "Oui, comme dans les 130 communes de la Métropole du Grand Paris. Nous n’avons pas de bureau à Rueil-Malmaison : l’audit et la formation ont lieu chez vous, avec 15 participants au maximum. Date et lieu sont fixés lors du Diagnostic IA gratuit de 45 minutes, avant toute réservation."
    },
    {
      q: "Rueil-sur-Seine ou l’Arsenal changent-ils votre façon d’intervenir ?",
      a: "Non. Ces quartiers servent de repères publics pour décrire où se trouvent les emplois de la commune. Nous n’avons aucun partenariat avec l’aménageur ni avec la Ville. Que votre équipe soit installée dans un immeuble de bureaux ou dans un autre quartier, le déroulé reste le même : audit de vos usages, puis formation pratique."
    }
  ]
};
