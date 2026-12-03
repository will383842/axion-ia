// Fiche locale Dunkerque : chiffres Urssaf (open.urssaf.fr) et geo.api.gouv.fr relevés le 2026-12-03.
// Aucun chiffre sans source (voir les champs url*) ; la prose ne reprend que ces champs.
import type { FicheLocale } from "./types";

export const FICHE_DUNKERQUE: FicheLocale = {
  slug: "dunkerque",
  nomVille: "Dunkerque",
  dateFiche: "2026-12-03",
  population: {
    valeur: 86263,
    source: "INSEE, population municipale, via geo.api.gouv.fr",
    url: "https://geo.api.gouv.fr/communes/59183?fields=nom,population,epci",
    consulteLe: "2026-12-03",
  },
  epci: {
    nom: "CU de Dunkerque",
    code: "245900428",
    population: 191478,
    nombreCommunes: 17,
    source: "geo.api.gouv.fr (intercommunalités)",
    url: "https://geo.api.gouv.fr/epcis/245900428/communes?fields=nom,code,population",
    urlPopulation: "https://geo.api.gouv.fr/epcis/245900428?fields=nom,population",
    communes: [
      "Armbouts-Cappel",
      "Bourbourg",
      "Bray-Dunes",
      "Cappelle-la-Grande",
      "Coudekerque-Branche",
      "Craywick",
      "Dunkerque",
      "Ghyvelde",
      "Grand-Fort-Philippe",
      "Grande-Synthe",
      "Gravelines",
      "Leffrinckoucke",
      "Loon-Plage",
      "Saint-Georges-sur-l'Aa",
      "Spycker",
      "Téteghem-Coudekerque-Village",
      "Zuydcoote",
    ],
    consulteLe: "2026-12-03",
  },
  entreprises: {
    millesime: 2025,
    perimetre: "commune",
    etablissements: 2298,
    salaries: 27526,
    urlTotal:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&where=code_commune%20in%20%28%2259183%22%29",
    urlSecteurs:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=secteur_na17%2C%20sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&group_by=secteur_na17&order_by=e%20desc&where=code_commune%20in%20%28%2259183%22%29&limit=20",
    source:
      "Urssaf, établissements employeurs et effectifs salariés du secteur privé, par commune et APE (au 31/12/2025)",
    consulteLe: "2026-12-03",
    secteurs: [
      { code: "GZ", libelle: "Commerce", etablissements: 486, salaries: 3465 },
      {
        code: "MN",
        libelle: "Activités scientifiques, techniques et services administratifs",
        etablissements: 400,
        salaries: 4142,
      },
      { code: "IZ", libelle: "Hébergement et restauration", etablissements: 296, salaries: 2044 },
      {
        code: "OQ",
        libelle: "Administration, enseignement, santé et action sociale (part privée)",
        etablissements: 261,
        salaries: 4747,
      },
      { code: "RU", libelle: "Autres activités de services", etablissements: 249, salaries: 1816 },
      { code: "FZ", libelle: "Construction", etablissements: 130, salaries: 2399 },
      { code: "HZ", libelle: "Transports", etablissements: 102, salaries: 2719 },
      { code: "C5", libelle: "Autres produits industriels", etablissements: 82, salaries: 3300 },
      {
        code: "DE",
        libelle: "Industries extractives, énergie, eau",
        etablissements: 21,
        salaries: 804,
      },
    ],
    infoCom: { etablissements: 31, salaries: 256 },
    extras: {
      transports: { etablissements: 102, salaries: 2719 },
      agroalimentaire: { etablissements: 52, salaries: 584 },
    },
  },
  institutions: [
    {
      nom: "Grand Port Maritime de Dunkerque",
      categorie: "zone",
      url: "https://www.dunkerque-port.fr/",
      role: "établissement public de l’État, port Est et port Ouest sur 17 km de littoral",
      consulteLe: "2026-12-03",
    },
    {
      nom: "Université du Littoral Côte d'Opale",
      categorie: "universite",
      url: "https://www.univ-littoral.fr/",
      role: "université implantée à Dunkerque, Calais, Boulogne-sur-Mer et Saint-Omer",
      consulteLe: "2026-12-03",
    },
    {
      nom: "CCI Littoral Hauts-de-France",
      categorie: "cci",
      url: "https://hautsdefrance.cci.fr/cci-littoral-hauts-de-france/",
      role: "chambre consulaire du littoral, avec une agence à Dunkerque",
      consulteLe: "2026-12-03",
    },
  ],
  prose: {
    tissu:
      "Dunkerque réunit, d’après l’Urssaf, 2 298 établissements employeurs privés et 27 526 salariés à fin 2025. Le commerce mène par les établissements (486), suivi des services scientifiques, techniques et administratifs (400) et de l’hébergement-restauration (296). Par l’emploi, la part privée de l’administration, de l’enseignement et de la santé (4 747 salariés) passe devant les services (4 142) et le commerce (3 465). L’industrie compte aussi : 82 établissements d’autres produits industriels emploient 3 300 salariés, et les transports 2 719.",
    ecosysteme:
      "Trois institutions publiques ou consulaires servent de repères. Le Grand Port Maritime de Dunkerque, établissement public de l’État, s’étend sur 17 kilomètres de littoral autour de deux sites, le port Est et le port Ouest. L’Université du Littoral Côte d’Opale possède des sites à Dunkerque, dont l’école d’ingénieurs EILCO. La CCI Littoral Hauts-de-France y tient une agence. Aucune entreprise n’est nommée : seules sont citées les institutions décrites par une page officielle.",
    zone: "Dunkerque est la plus peuplée des 17 communes de la communauté urbaine, qui rassemble 191 478 habitants. Gravelines, Grande-Synthe, Coudekerque-Branche, Loon-Plage et Bourbourg en font partie, ce qui élargit le bassin d’entreprises bien au-delà de la ville. Quelle que soit la commune, c’est chez vous que se tient la Journée IA. Le matin, nous regardons comment le travail circule, puis l’après-midi est une séance de formation pour 15 personnes au plus. En amont, et avant toute réservation, un entretien gratuit de trois quarts d’heure permet de la préparer.",
  },
  faqLocale: [
    {
      q: "Le commerce domine-t-il l’emploi privé à Dunkerque ?",
      a: "Par le nombre d’établissements, oui : 486 selon l’Urssaf au 31 décembre 2025. Par les salariés, non : 3 465 dans le commerce, contre 4 142 pour les services scientifiques, techniques et administratifs et 4 747 pour la part privée de l’administration, de l’enseignement et de la santé. Le tissu mêle de nombreuses petites structures commerciales et des employeurs plus gros ; l’audit s’adapte à chacun.",
    },
    {
      q: "Comment lire les chiffres de l’industrie à Dunkerque ?",
      a: "Le chiffre communal ne retient que les établissements de la commune : 82 établissements d’autres produits industriels pour 3 300 salariés, et 21 dans l’énergie, l’eau et les industries extractives pour 804 salariés. Il ne remplace pas une lecture du bassin entier. Si votre atelier ou votre bureau d’études travaille pour l’industrie, la Journée IA s’appuie sur vos tâches courantes : devis, fiches de suivi, comptes rendus.",
    },
    {
      q: "Une entreprise de Gravelines ou de Grande-Synthe peut-elle réserver ?",
      a: "Oui. Ces deux communes appartiennent, avec Dunkerque, aux 17 communes de la communauté urbaine (191 478 habitants). Le matin sert à observer, l’après-midi à former : tout se passe chez vous, avec 15 personnes au plus. Nous arrêtons ensemble la date et l’adresse au cours d’un entretien gratuit, avant toute réservation.",
    },
  ],
  identite: {
    consulteLe: "2026-12-03",
    paragraphes: [
      {
        texte:
          "À Dunkerque, le carnaval s’organise en bandes, avec bals, tambours-majors et déguisements, et la Ville publie le calendrier des bandes et des bals : mieux vaut le consulter avant de fixer un rendez-vous. L’esprit vient de la bande des pêcheurs. Les premières seraient des fêtes d’armateurs avant les campagnes de pêche à la morue en Islande, et la tradition a été relancée en 1872 par Jean-François Marchel, dit Cô-Genièvre.",
        sources: [
          "https://www.ville-dunkerque.fr/decouvrir-sortir-bouger/le-carnaval-de-dunkerque/histoire",
          "https://www.ville-dunkerque.fr/decouvrir-sortir-bouger/le-carnaval-de-dunkerque/calendrier-des-bandes-et-des-bals",
          "https://www.ville-dunkerque.fr/decouvrir-sortir-bouger/histoire-patrimoine/lhistoire-de-dunkerque/la-peche-a-islande",
        ],
      },
      {
        texte:
          "Le jet de harengs, que le guide carnaval de l’office de tourisme date de 1962, se lance depuis le balcon de l’hôtel de ville. Le Musée maritime et portuaire, quai de la Citadelle, raconte la pêche à Islande et le lien de la ville avec son port. Rosendaël, Malo-les-Bains et Fort-Mardyck ont chacune leur bande.",
        sources: [
          "https://www.dunkerque-tourisme.fr/app/uploads/dunkerque/2020/07/dunkerque-guide-carnaval.pdf",
          "https://www.dunkerque-tourisme.fr/offres/visites-degustation-carnaval-entrez-dans-la-bande-dunkerque-fr-6189604/",
          "https://www.ville-dunkerque.fr/fileadmin/user_upload/Actualites/vafm-novembre25-planche.pdf",
        ],
      },
    ],
  },
};
