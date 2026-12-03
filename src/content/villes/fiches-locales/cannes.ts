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
      role: "université dont un site se trouve à Cannes (Bastide Rouge) et un autre à SophiaTech, dans le technopôle de Sophia Antipolis",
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
      "Cannes compte 4 026 établissements employeurs privés et 27 521 salariés (Urssaf, 31 décembre 2025). Le commerce a le plus d’établissements (986), mais l’hébergement et la restauration emploient davantage : 7 095 salariés dans 631 établissements, contre 5 590 pour le commerce. Les activités immobilières (312 établissements) en comptent presque autant que l’administration, l’enseignement et la santé privés (316). Seuls quatre établissements de fabrication de matériels de transport emploient 1 744 personnes.",
    ecosysteme:
      "Université Côte d’Azur décrit le site Campus Cannes - Bastide Rouge comme un lieu à fort potentiel de partenariats innovants, et gère aussi SophiaTech, dans le technopôle de Sophia Antipolis. L’aéroport de Cannes-Mandelieu, géré par Aéroports de la Côte d’Azur, se positionne sur l’aviation générale et d’affaires. La CCI Nice Côte d’Azur accompagne les entreprises des Alpes-Maritimes. Nous ne sommes liés à aucun de ces organismes et ne les présentons pas comme des interlocuteurs locaux.",
    zone: "Cannes est la commune principale de la CA Cannes Pays de Lérins, 159 187 habitants et cinq communes : Le Cannet, Mandelieu-la-Napoule, Mougins et Théoule-sur-Mer complètent la liste. Sans local sur place, nous venons dans vos murs : audit de 2 à 4 h le matin, formation de 4 h l’après-midi, 15 personnes au maximum. Le Diagnostic IA gratuit, 45 minutes d’échange, sert à fixer le lieu et à repérer les tâches qui reviennent chaque semaine.",
  },
  faqLocale: [
    {
      q: "L’hébergement et la restauration emploient-ils plus que le commerce à Cannes ?",
      a: "Oui, selon l’Urssaf (31 décembre 2025) : 7 095 salariés dans l’hébergement et la restauration, contre 5 590 dans le commerce, bien que celui-ci compte plus d’établissements (986 contre 631). Un hôtel, un restaurant ou une boutique ont des tâches répétitives voisines : réponses aux clients, plannings, commandes. La Journée IA les traite à l’échelle de votre équipe.",
    },
    {
      q: "Une entreprise du Cannet ou de Mougins peut-elle réserver ?",
      a: "Oui. Le Cannet, Mougins, Mandelieu-la-Napoule et Théoule-sur-Mer forment avec Cannes l’agglomération Cannes Pays de Lérins. Nous n’avons pas de bureau à Cannes : l’audit et la formation ont lieu dans vos locaux, et la formation est limitée à 15 personnes. Le lieu et la date se fixent pendant le Diagnostic IA gratuit.",
    },
    {
      q: "Que montrent les chiffres de l’immobilier à Cannes ?",
      a: "L’Urssaf recense 312 établissements d’activités immobilières pour 955 salariés, soit de petites équipes. Cela ne dit rien de vos besoins précis : annonces, comptes rendus de visite, courriers aux propriétaires. Nous les découvrons à l’audit, puis nous classons avec vous des cas d’usage réalistes. Une agence ou un indépendant suivent la même démarche.",
    },
  ],
};
