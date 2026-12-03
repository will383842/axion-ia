// Fiche locale Cannes : chiffres Urssaf (open.urssaf.fr) et geo.api.gouv.fr relevés le 2026-12-03.
// Aucun chiffre sans source (voir les champs url*) ; la prose ne reprend que ces champs.
import type { FicheLocale } from "./types";

export const FICHE_CANNES: FicheLocale = {
  slug: "cannes",
  nomVille: "Cannes",
  dateFiche: "2026-12-03",
  population: {
    valeur: 74350,
    source: "INSEE, population municipale, via geo.api.gouv.fr",
    url: "https://geo.api.gouv.fr/communes/06029?fields=nom,population,epci",
    consulteLe: "2026-12-03",
  },
  epci: {
    nom: "CA Cannes Pays de Lérins",
    code: "200039915",
    population: 159187,
    nombreCommunes: 5,
    source: "geo.api.gouv.fr (intercommunalités)",
    url: "https://geo.api.gouv.fr/epcis/200039915/communes?fields=nom,code,population",
    urlPopulation: "https://geo.api.gouv.fr/epcis/200039915?fields=nom,population",
    communes: ["Cannes", "Le Cannet", "Mandelieu-la-Napoule", "Mougins", "Théoule-sur-Mer"],
    consulteLe: "2026-12-03",
  },
  entreprises: {
    millesime: 2025,
    perimetre: "commune",
    etablissements: 4026,
    salaries: 27521,
    urlTotal:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&where=code_commune%20in%20%28%2206029%22%29",
    urlSecteurs:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=secteur_na17%2C%20sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&group_by=secteur_na17&order_by=e%20desc&where=code_commune%20in%20%28%2206029%22%29&limit=20",
    source:
      "Urssaf, établissements employeurs et effectifs salariés du secteur privé, par commune et APE (au 31/12/2025)",
    consulteLe: "2026-12-03",
    secteurs: [
      { code: "GZ", libelle: "Commerce", etablissements: 986, salaries: 5590 },
      {
        code: "MN",
        libelle: "Activités scientifiques, techniques et services administratifs",
        etablissements: 717,
        salaries: 3493,
      },
      { code: "IZ", libelle: "Hébergement et restauration", etablissements: 631, salaries: 7095 },
      { code: "RU", libelle: "Autres activités de services", etablissements: 335, salaries: 1629 },
      {
        code: "OQ",
        libelle: "Administration, enseignement, santé et action sociale (part privée)",
        etablissements: 316,
        salaries: 3297,
      },
      { code: "LZ", libelle: "Activités immobilières", etablissements: 312, salaries: 955 },
      { code: "FZ", libelle: "Construction", etablissements: 272, salaries: 910 },
      {
        code: "C4",
        libelle: "Fabrication de matériels de transport",
        etablissements: 4,
        salaries: 1744,
      },
    ],
    infoCom: { etablissements: 66, salaries: 397 },
    extras: {
      transports: { etablissements: 87, salaries: 822 },
      agroalimentaire: { etablissements: 50, salaries: 341 },
    },
  },
  institutions: [
    {
      nom: "CCI Nice Côte d’Azur",
      categorie: "cci",
      url: "https://www.cote-azur.cci.fr/",
      role: "chambre qui accompagne les entreprises et les acteurs publics des Alpes-Maritimes",
      consulteLe: "2026-12-03",
    },
    {
      nom: "Université Côte d’Azur",
      categorie: "universite",
      url: "https://univ-cotedazur.fr/visite-des-campus",
      role: "université dont le campus cannois de Bastide Rouge est consacré aux industries culturelles et créatives ; elle a aussi un site à SophiaTech, dans le technopôle de Sophia Antipolis",
      consulteLe: "2026-12-03",
    },
    {
      nom: "Aéroport Cannes-Mandelieu",
      categorie: "aeroport",
      url: "https://www.cannes.aeroport.fr/",
      role: "aéroport d’aviation générale et d’affaires, géré par Aéroports de la Côte d’Azur",
      consulteLe: "2026-12-03",
    },
  ],
  prose: {
    tissu:
      "Selon l’Urssaf, Cannes comptait fin 2025 4 026 employeurs privés pour 27 521 salariés. Le commerce a le plus d’établissements (986), mais l’hébergement et la restauration emploient davantage : 7 095 salariés dans 631 établissements, contre 5 590 pour le commerce. Les activités immobilières (312 établissements) en comptent presque autant que l’administration, l’enseignement et la santé privés (316). Seuls quatre établissements de fabrication de matériels de transport emploient 1 744 personnes.",
    ecosysteme:
      "Entre Cannes et Mandelieu-la-Napoule, le site de Thales Alenia Space est dédié aux satellites. Autour du Palais des Festivals et des Congrès, RX France organise plusieurs salons professionnels, dont le MIPIM, le MIPTV et le Cannes Yachting Festival. Université Côte d’Azur a reçu les clés de son campus de Bastide Rouge, consacré aux industries culturelles et créatives, et dispose aussi d’un site à SophiaTech. L’aéroport de Cannes-Mandelieu accueille l’aviation générale et d’affaires ; la CCI Nice Côte d’Azur accompagne les entreprises des Alpes-Maritimes. À Mandelieu-la-Napoule, la Fête du mimosa rythme l’hiver.",
    zone: "L’agglomération Cannes Pays de Lérins (159 187 habitants) réunit cinq communes : Cannes, Le Cannet, Mandelieu-la-Napoule, Mougins et Théoule-sur-Mer. La Journée IA se tient dans vos locaux : un audit de 2 à 4 h, puis quatre heures de formation pour 15 personnes au plus. Un entretien gratuit d’environ 45 minutes, préalable à toute réservation, fixe le lieu et dégage les tâches qui se répètent.",
  },
  faqLocale: [
    {
      q: "L’hébergement et la restauration emploient-ils plus que le commerce à Cannes ?",
      a: "Oui, selon l’Urssaf (31 décembre 2025) : 7 095 salariés dans l’hébergement et la restauration, contre 5 590 dans le commerce, bien que celui-ci compte plus d’établissements (986 contre 631). Un hôtel, un restaurant ou une boutique ont des tâches répétitives voisines : réponses aux clients, plannings, commandes. La Journée IA les traite à l’échelle de votre équipe.",
    },
    {
      q: "Une entreprise du Cannet ou de Mougins peut-elle réserver ?",
      a: "Oui : Le Cannet, Mougins, Mandelieu-la-Napoule et Théoule-sur-Mer forment avec Cannes l’agglomération Cannes Pays de Lérins, et leurs entreprises réservent comme celles de la ville centre. Le groupe formé compte 15 personnes au maximum. L’entretien gratuit d’environ 45 minutes, préalable à toute réservation, convient du lieu et de la date.",
    },
    {
      q: "Que montrent les chiffres de l’immobilier à Cannes ?",
      a: "L’Urssaf recense 312 établissements d’activités immobilières pour 955 salariés, soit de petites équipes. Cela ne dit rien de vos besoins précis : annonces, comptes rendus de visite, courriers aux propriétaires. L’audit les fait apparaître ; ensemble, nous retenons ensuite les usages qui tiennent la route. Une agence ou un indépendant suivent la même démarche.",
    },
  ],
  identite: {
    consulteLe: "2026-12-03",
    paragraphes: [
      {
        texte:
          "Depuis le Vieux-Port, une courte traversée mène aux îles de Lérins : Sainte-Marguerite, sous les pins, ancienne prison du Masque de fer, et Saint-Honorat, où les moines cisterciens cultivent 8 hectares de vignes. Soigner un travail dans la durée, la vigne des moines en dit long.",
        sources: [
          "https://en.cannes-france.com/discover-visit/must-see-places/",
          "https://en.cannes-france.com/discover-visit/lerins-islands/saint-honorat-island/",
        ],
      },
      {
        texte:
          "Le Suquet, plus ancien quartier de Cannes, domine la baie depuis sa colline, un recul bien utile avant de choisir la suite. À son pied, le marché couvert Forville, bâti dans les années 1930, accueille maraîchers, producteurs et pêcheurs locaux. Quant au Palais des Festivals, au bout de la Croisette, quand le tapis rouge se déroule, la ville s’organise autour des mêmes dates : mieux vaut caler son agenda à l’avance.",
        sources: [
          "https://en.cannes-france.com/must-see/le-suquet-cannes",
          "https://en.cannes-france.com/what-to-do/markets-of-cannes/forville-market/",
          "https://en.cannes-france.com/what-to-do/tour-des-marches-2/",
          "https://en.cannes-france.com/discover-visit/must-see-places/",
        ],
      },
    ],
  },
};
