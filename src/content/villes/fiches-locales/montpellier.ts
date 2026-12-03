// Fiche locale Montpellier : chiffres Urssaf (open.urssaf.fr) et geo.api.gouv.fr relevés le 2026-11-18 ; institutions et textes revus le 2026-12-02.
// Aucun chiffre sans source (voir les champs url*) ; la prose ne reprend que ces champs.
import type { FicheLocale } from "./types";

export const FICHE_MONTPELLIER: FicheLocale = {
  slug: "montpellier",
  nomVille: "Montpellier",
  dateFiche: "2026-12-02",
  population: {
    valeur: 310240,
    source: "INSEE, population municipale, via geo.api.gouv.fr",
    url: "https://geo.api.gouv.fr/communes/34172?fields=nom,population,epci",
    consulteLe: "2026-11-18",
  },
  epci: {
    nom: "Montpellier Méditerranée Métropole",
    code: "243400017",
    population: 516657,
    nombreCommunes: 31,
    source: "geo.api.gouv.fr (intercommunalités)",
    url: "https://geo.api.gouv.fr/epcis/243400017/communes?fields=nom,code,population",
    urlPopulation: "https://geo.api.gouv.fr/epcis/243400017?fields=nom,population",
    communes: [
      "Baillargues",
      "Beaulieu",
      "Castelnau-le-Lez",
      "Castries",
      "Clapiers",
      "Cournonsec",
      "Cournonterral",
      "Fabrègues",
      "Grabels",
      "Jacou",
      "Juvignac",
      "Lattes",
      "Lavérune",
      "Le Crès",
      "Montaud",
      "Montferrier-sur-Lez",
      "Montpellier",
      "Murviel-lès-Montpellier",
      "Pérols",
      "Pignan",
      "Prades-le-Lez",
      "Restinclières",
      "Saint-Brès",
      "Saint-Drézéry",
      "Saint-Geniès-des-Mourgues",
      "Saint-Georges-d'Orques",
      "Saint-Jean-de-Védas",
      "Saussan",
      "Sussargues",
      "Vendargues",
      "Villeneuve-lès-Maguelone",
    ],
    consulteLe: "2026-11-18",
  },
  entreprises: {
    millesime: 2025,
    perimetre: "commune",
    etablissements: 10241,
    salaries: 106228,
    urlTotal:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&where=code_commune%20in%20(%2234172%22)",
    urlSecteurs:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=secteur_na17%2C%20sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&group_by=secteur_na17&order_by=e%20desc&where=code_commune%20in%20(%2234172%22)&limit=20",
    source:
      "Urssaf, établissements employeurs et effectifs salariés du secteur privé, par commune et APE (au 31/12/2025)",
    consulteLe: "2026-11-18",
    secteurs: [
      {
        code: "MN",
        libelle: "Activités scientifiques, techniques et services administratifs",
        etablissements: 2160,
        salaries: 22346,
      },
      {
        code: "GZ",
        libelle: "Commerce",
        etablissements: 1641,
        salaries: 13847,
      },
      {
        code: "IZ",
        libelle: "Hébergement et restauration",
        etablissements: 1289,
        salaries: 9250,
      },
      {
        code: "RU",
        libelle: "Autres activités de services",
        etablissements: 1242,
        salaries: 6073,
      },
    ],
    infoCom: {
      etablissements: 574,
      salaries: 8230,
    },
    extras: {
      transports: {
        etablissements: 4,
        salaries: 187,
      },
      agroalimentaire: {
        etablissements: 144,
        salaries: 1025,
      },
    },
  },
  institutions: [
    {
      nom: "Université de Montpellier",
      categorie: "universite",
      url: "https://www.umontpellier.fr/",
      role: "université montpelliéraine",
      consulteLe: "2026-12-02",
    },
    {
      nom: "Aéroport Montpellier Méditerranée",
      categorie: "aeroport",
      url: "https://www.montpellier.aeroport.fr/fr",
      role: "aéroport de la métropole",
      consulteLe: "2026-12-02",
    },
    {
      nom: "Institut Agro Montpellier",
      categorie: "ecole",
      url: "https://www.institut-agro-montpellier.fr/",
      role: "grand établissement public formant des cadres pour l’agriculture, l’alimentation et l’environnement",
      consulteLe: "2026-12-02",
    },
  ],
  prose: {
    tissu:
      "Montpellier abrite, d’après l’Urssaf, 10 241 établissements employeurs privés et 106 228 salariés au 31 décembre 2025. En tête, les activités scientifiques, techniques et administratives : 2 160 établissements et 22 346 salariés. Le commerce vient ensuite avec 1 641 établissements mais 13 847 salariés, nettement moins que le premier secteur. Puis l’hébergement-restauration (1 289 établissements, 9 250 salariés) et les autres services (1 242, 6 073 salariés). La ville ne se résume pas à ses bureaux : 144 établissements agroalimentaires y emploient 1 025 salariés, et 574 établissements d’information et de communication en emploient 8 230.",
    ecosysteme:
      "Trois organismes situent le territoire. L’Université de Montpellier, pour la formation, la recherche et l’innovation. L’Institut Agro Montpellier, établissement public ouvert sur la Méditerranée et les pays du Sud, dont le site évoque des cursus d’ingénieur, de master et de doctorat autour de l’agriculture, de l’alimentation et de l’environnement. L’aéroport Montpellier Méditerranée, qui met en avant ses vols directs vers l’Europe et le bassin méditerranéen. Nous les citons après lecture de leurs sites, sans partenariat ni entreprise nommée.",
    zone: "Montpellier Méditerranée Métropole compte 31 communes et 516 657 habitants : Castelnau-le-Lez, Lattes, Pérols, Juvignac, Saint-Jean-de-Védas, Villeneuve-lès-Maguelone, Jacou, Le Crès, Grabels, Baillargues et Fabrègues en font partie. Notre équipe ne dispose d’aucun bureau sur place ; elle vient dans une salle de votre entreprise, au jour fixé avec vous. Un échange préalable de 45 minutes, sans frais, permet de s’entendre sur l’adresse. Audit de 2 à 4 h le matin ; formation de 4 h l’après-midi, 15 personnes au plus.",
  },
  faqLocale: [
    {
      q: "Quel poids a l’agroalimentaire parmi les employeurs de Montpellier ?",
      a: "Selon l’Urssaf, 144 établissements agroalimentaires y emploient 1 025 salariés, sur 10 241 établissements employeurs privés. C’est une branche parmi d’autres, loin derrière les activités scientifiques et techniques (2 160 établissements). L’Institut Agro Montpellier, qui forme des cadres pour l’agriculture et l’alimentation, sert de repère public ; la journée, elle, part de vos propres dossiers, quelle que soit votre activité, vigneron ou comptable.",
    },
    {
      q: "La journée peut-elle se tenir à Lattes, Pérols ou Castelnau-le-Lez ?",
      a: "Oui. Lattes, Pérols, Castelnau-le-Lez, Juvignac, Jacou, Saint-Jean-de-Védas : les 31 communes de la métropole sont possibles, jusqu’à Villeneuve-lès-Maguelone. Aucun local n’est à rejoindre, puisque l’audit et la formation se déroulent chez vous. L’échange préalable de 45 minutes, sans frais, précise le jour, l’adresse et le nombre de participants ; vous ne réservez la journée qu’ensuite.",
    },
    {
      q: "Quels secteurs de bureau sont les plus nombreux à Montpellier ?",
      a: "Les activités scientifiques, techniques et administratives arrivent devant : 2 160 établissements, 22 346 salariés. Viennent le commerce (1 641), l’hébergement-restauration (1 289) et les autres services (1 242), puis 574 établissements d’information et de communication. Le tissu est donc dominé par le travail de bureau, où courriels, comptes rendus, devis et réponses aux clients reviennent chaque jour : l’IA générative y trouve sa matière.",
    },
  ],
};
