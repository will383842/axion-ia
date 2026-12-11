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
  identite: {
    consulteLe: "2026-12-03",
    paragraphes: [
      {
        texte:
          "Les statuts de l’universitas medicorum de Montpellier datent de 1220, et l’Université présente sa faculté de médecine comme la plus ancienne école de médecine encore en activité dans le monde. Le Jardin des plantes, fondé en 1593 sous Henri IV pour former les futurs médecins, passe pour le plus ancien jardin botanique de France.",
        sources: [
          "https://facmedecine.umontpellier.fr/en/patrimoine-historique/son-histoire/",
          "https://www.umontpellier.fr/en/agenda/800-ans-de-la-plus-ancienne-faculte-de-medecine-au-monde",
          "https://www.umontpellier.fr/en/universite/patrimoine/jardin-des-plantes",
          "https://facmedecine.umontpellier.fr/en/jardin-des-plantes/histoire-et-patrimoine-du-jardin/",
        ],
      },
      {
        texte:
          "La place de la Comédie, surnommée l’Œuf pour sa forme, est dominée par l’Opéra Comédie, inauguré le 1ᵉʳ octobre 1888. Au Peyrou, le château d’eau reçoit l’eau de l’aqueduc Saint-Clément, dit des Arceaux, et la statue équestre de Louis XIV occupe le centre de la promenade. Le quartier Antigone, dessiné par Ricardo Bofill, est né d’un projet lancé par la Ville en 1979.",
        sources: [
          "https://www.montpellier-france.com/offers/place-de-la-comedie-montpellier-en-3835122",
          "https://www.archives.montpellier.fr/sites/default/files/2023-10/Fiche%20territoire%20-%20Opera%20Comedie%20Montpellier.pdf",
          "https://www.herault-tourisme.com/fr/fiche/patrimoine-culturel/aqueduc-saint-clement-dit-des-arceaux-montpellier_TFOPCULAR034V50LMT4/",
          "https://www.herault-tourisme.com/fr/fiche/patrimoine-culturel/place-du-peyrou-montpellier_TFOPCULAR034V50VDYM/",
          "https://www.culture.gouv.fr/Regions/Drac-Occitanie/Actualites/Actualite-a-la-une/Hommage-a-Ricardo-Bofill-architecte-du-quartier-Antigone-a-Montpellier",
        ],
      },
      {
        texte:
          "D’après la brochure municipale de 2024, la Ville compte quatre halles couvertes et vingt-trois marchés, dont les halles Laissac et Jacques Cœur. Hérault Tourisme présente la grisette comme l’unique spécialité historique et authentique de Montpellier, vendue à la boutique de l’office de tourisme. Au nord-est de l’Hérault, autour du massif, dix-sept communes produisent le Pic Saint-Loup, AOP au niveau européen depuis juillet 2023.",
        sources: [
          "https://www.montpellier.fr/sites/default/files/2025-02/Halles-et-marches-2024.pdf",
          "https://www.herault-tourisme.com/fr/fiche/commerces-et-services/les-grisettes-de-montpellier-montpellier_TFOL6613LAR034V5199D1",
          "https://inao.gouv.fr/en/aop-pic-saint-loup",
          "https://inao.gouv.fr/sites/default/files/2024-10/CP%20INAO_Viticulture_Pic%20Saint-Loup_reconnu_AOP.pdf",
        ],
      },
    ],
  },
};
