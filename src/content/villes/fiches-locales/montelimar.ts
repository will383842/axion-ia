// Fiche locale Montélimar : chiffres Urssaf (open.urssaf.fr) et geo.api.gouv.fr relevés le 2026-12-03.
// Aucun chiffre sans source (voir les champs url*) ; la prose ne reprend que ces champs.
import type { FicheLocale } from "./types";

export const FICHE_MONTELIMAR: FicheLocale = {
  slug: "montelimar",
  nomVille: "Montélimar",
  dateFiche: "2026-12-03",
  population: {
    valeur: 40595,
    source: "INSEE, population municipale, via geo.api.gouv.fr",
    url: "https://geo.api.gouv.fr/communes/26198?fields=nom,population,epci",
    consulteLe: "2026-12-03",
  },
  epci: {
    nom: "CA Montélimar Agglomération",
    code: "200040459",
    population: 69275,
    nombreCommunes: 27,
    source: "geo.api.gouv.fr (intercommunalités)",
    url: "https://geo.api.gouv.fr/epcis/200040459/communes?fields=nom,code,population",
    urlPopulation: "https://geo.api.gouv.fr/epcis/200040459?fields=nom,population",
    communes: [
      "Allan",
      "Ancône",
      "Bonlieu-sur-Roubion",
      "Charols",
      "Châteauneuf-du-Rhône",
      "Cléon-d'Andran",
      "Condillac",
      "Espeluche",
      "La Bâtie-Rolland",
      "La Coucourde",
      "La Laupie",
      "La Touche",
      "Les Tourrettes",
      "Manas",
      "Marsanne",
      "Montboucher-sur-Jabron",
      "Montélimar",
      "Portes-en-Valdaine",
      "Puy-Saint-Martin",
      "Puygiron",
      "Rochefort-en-Valdaine",
      "Roynac",
      "Saint-Gervais-sur-Roubion",
      "Saint-Marcel-lès-Sauzet",
      "Saulce-sur-Rhône",
      "Sauzet",
      "Savasse",
    ],
    consulteLe: "2026-12-03",
  },
  entreprises: {
    millesime: 2025,
    perimetre: "commune",
    etablissements: 1724,
    salaries: 16227,
    urlTotal:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&where=code_commune%20in%20%28%2226198%22%29",
    urlSecteurs:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=secteur_na17%2C%20sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&group_by=secteur_na17&order_by=e%20desc&where=code_commune%20in%20%28%2226198%22%29&limit=20",
    source:
      "Urssaf, établissements employeurs et effectifs salariés du secteur privé, par commune et APE (au 31/12/2025)",
    consulteLe: "2026-12-03",
    secteurs: [
      { code: "GZ", libelle: "Commerce", etablissements: 492, salaries: 3787 },
      {
        code: "MN",
        libelle: "Activités scientifiques, techniques et services administratifs",
        etablissements: 281,
        salaries: 2433,
      },
      { code: "FZ", libelle: "Construction", etablissements: 173, salaries: 1386 },
      {
        code: "OQ",
        libelle: "Administration, enseignement, santé et action sociale (part privée)",
        etablissements: 155,
        salaries: 1845,
      },
      { code: "IZ", libelle: "Hébergement et restauration", etablissements: 145, salaries: 937 },
      { code: "HZ", libelle: "Transports", etablissements: 54, salaries: 2568 },
      { code: "C1", libelle: "Industries agroalimentaires", etablissements: 49, salaries: 468 },
    ],
    infoCom: { etablissements: 18, salaries: 134 },
    extras: {
      transports: { etablissements: 54, salaries: 2568 },
      agroalimentaire: { etablissements: 49, salaries: 468 },
    },
  },
  institutions: [
    {
      nom: "CCI Drôme",
      categorie: "cci",
      url: "https://www.drome.cci.fr/",
      role: "chambre de commerce et d'industrie, siège à Valence et antenne à Montélimar",
      consulteLe: "2026-12-03",
    },
    {
      nom: "Montélimar Agglomération",
      categorie: "zone",
      url: "https://www.montelimar-agglo.fr/",
      role: "intercommunalité qui gère 15 zones d'activités (rapport de développement durable)",
      consulteLe: "2026-12-03",
    },
    {
      nom: "Gare de Montélimar",
      categorie: "gare",
      url: "https://www.garesetconnexions.sncf/fr/gares-services/montelimar/infos-pratiques",
      role: "gare SNCF desservie par des TGV INOUI",
      consulteLe: "2026-12-03",
    },
  ],
  prose: {
    tissu:
      "Montélimar rassemble 1 724 établissements employeurs privés et 16 227 salariés (Urssaf, 31 décembre 2025). Le commerce est en tête : 492 établissements et 3 787 salariés. Viennent les services scientifiques, techniques et administratifs (281 établissements), puis la construction (173). Un chiffre se détache : les transports comptent 54 établissements mais 2 568 salariés, plus que la construction (1 386), qui a pourtant trois fois plus d’établissements. Les industries agroalimentaires comptent 49 établissements et 468 salariés.",
    ecosysteme:
      "Les repères retenus sont publics. La CCI Drôme, dont le siège est à Valence, tient une antenne à Montélimar. Montélimar Agglomération gère 15 zones d’activités, selon son rapport de développement durable. La gare de Montélimar, présentée par SNCF Gares & Connexions, est desservie par des TGV INOUI. Aucun établissement d’enseignement supérieur de la commune n’est cité : aucun site officiel lu pour cette fiche n’en confirme.",
    zone: "Montélimar est la plus peuplée des 27 communes de Montélimar Agglomération, qui compte 69 275 habitants. Allan, Sauzet, Savasse, Saulce-sur-Rhône et Châteauneuf-du-Rhône appartiennent à la même agglomération. Pour une société de ces communes, la Journée IA a lieu sur site. Elle commence par un temps d’audit, se poursuit par quatre heures de formation et accueille 15 personnes au plus ; un entretien gratuit de 45 minutes la prépare en choisissant les tâches.",
  },
  faqLocale: [
    {
      q: "Que dit l’Urssaf des transports à Montélimar ?",
      a: "54 établissements et 2 568 salariés au 31 décembre 2025, soit des employeurs en moyenne bien plus gros que ceux du commerce (492 établissements pour 3 787 salariés). Ces chiffres situent le secteur, pas vos besoins. Le temps d’audit du matin les relève : tournées, bons de livraison, courriers aux clients, planning. La séance d’après-midi réunit ensuite 15 personnes au plus.",
    },
    {
      q: "Le commerce devance-t-il la construction à Montélimar ?",
      a: "Oui : le commerce compte 492 établissements et 3 787 salariés, la construction 173 et 1 386 (Urssaf, 31 décembre 2025), soit près de trois fois plus d’établissements. Pour une boutique comme pour une entreprise du bâtiment, la Journée IA commence par les tâches répétitives, relances, devis ou comptes rendus, choisies avec vous lors d’un entretien gratuit.",
    },
    {
      q: "Une entreprise de Sauzet ou de Savasse peut-elle réserver ?",
      a: "Oui. Sauzet et Savasse sont deux des 27 communes de Montélimar Agglomération (69 275 habitants). Tout se passe dans vos locaux, la séance de formation étant limitée à 15 personnes. Le jour et l’adresse sont convenus à l’avance, avant que vous ne réserviez.",
    },
  ],
};
