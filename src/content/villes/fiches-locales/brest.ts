// Fiche locale Brest : chiffres Urssaf (open.urssaf.fr) et geo.api.gouv.fr relevés le 2026-12-02.
// Aucun chiffre sans source (voir les champs url*) ; la prose ne reprend que ces champs.
import type { FicheLocale } from "./types";

export const FICHE_BREST: FicheLocale = {
  slug: "brest",
  nomVille: "Brest",
  dateFiche: "2026-12-02",
  population: {
    valeur: 142346,
    source: "INSEE, population municipale, via geo.api.gouv.fr",
    url: "https://geo.api.gouv.fr/communes/29019?fields=nom,population,epci",
    consulteLe: "2026-12-02",
  },
  epci: {
    nom: "Brest Métropole",
    code: "242900314",
    population: 215278,
    nombreCommunes: 8,
    source: "geo.api.gouv.fr (intercommunalités)",
    url: "https://geo.api.gouv.fr/epcis/242900314/communes?fields=nom,code,population",
    urlPopulation: "https://geo.api.gouv.fr/epcis/242900314?fields=nom,population",
    communes: [
      "Bohars",
      "Brest",
      "Gouesnou",
      "Guilers",
      "Guipavas",
      "Le Relecq-Kerhuon",
      "Plougastel-Daoulas",
      "Plouzané",
    ],
    consulteLe: "2026-12-02",
  },
  entreprises: {
    millesime: 2025,
    perimetre: "commune",
    etablissements: 3759,
    salaries: 45177,
    urlTotal:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&where=code_commune%20in%20(%2229019%22)",
    urlSecteurs:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=secteur_na17%2C%20sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&group_by=secteur_na17&order_by=e%20desc&where=code_commune%20in%20(%2229019%22)&limit=20",
    source:
      "Urssaf, établissements employeurs et effectifs salariés du secteur privé, par commune et APE (au 31/12/2025)",
    consulteLe: "2026-12-02",
    secteurs: [
      {
        code: "GZ",
        libelle: "Commerce",
        etablissements: 798,
        salaries: 6371,
      },
      {
        code: "MN",
        libelle: "Activités scientifiques, techniques et services administratifs",
        etablissements: 689,
        salaries: 6673,
      },
      {
        code: "IZ",
        libelle: "Hébergement et restauration",
        etablissements: 463,
        salaries: 3641,
      },
      {
        code: "RU",
        libelle: "Autres activités de services",
        etablissements: 456,
        salaries: 2740,
      },
      {
        code: "OQ",
        libelle: "Administration, enseignement, santé et action sociale (part privée)",
        etablissements: 434,
        salaries: 8977,
      },
    ],
    infoCom: {
      etablissements: 126,
      salaries: 1908,
    },
    extras: {
      transports: {
        etablissements: 9,
        salaries: 213,
      },
      agroalimentaire: {
        etablissements: 63,
        salaries: 618,
      },
    },
  },
  institutions: [
    {
      nom: "Université de Bretagne Occidentale",
      categorie: "universite",
      url: "https://www.univ-brest.fr/fr",
      role: "université implantée à Brest et dans plusieurs autres villes bretonnes",
      consulteLe: "2026-12-02",
    },
    {
      nom: "IMT Atlantique",
      categorie: "ecole",
      url: "https://www.imt-atlantique.fr/fr",
      role: "grande école d’ingénieurs qui associe numérique, énergie et environnement, avec un campus à Brest",
      consulteLe: "2026-12-02",
    },
    {
      nom: "ENSTA",
      categorie: "ecole",
      url: "https://www.ensta.fr/",
      role: "école nationale supérieure de techniques avancées, avec un campus à Brest",
      consulteLe: "2026-12-02",
    },
    {
      nom: "Pôle Mer Bretagne Atlantique",
      categorie: "pole",
      url: "https://www.pole-mer-bretagne-atlantique.com/",
      role: "pôle consacré à la mer, dont l’agenda annonce des rencontres à Brest",
      consulteLe: "2026-12-02",
    },
  ],
  prose: {
    tissu:
      "Brest, c’est 3 759 employeurs du privé et 45 177 emplois salariés au dernier relevé de l’Urssaf, arrêté fin 2025. Le commerce passe en tête avec 798 établissements, suivi du pôle scientifique et technique (689), de l’hébergement-restauration (463) et des autres services (456). Le chiffre marquant se situe ailleurs : la santé, l’enseignement et l’administration côté privé n’alignent que 434 établissements, mais 8 977 salariés, soit plus que le commerce (6 371). L’information et la communication ajoute 126 établissements.",
    ecosysteme:
      "Brest rassemble plusieurs repères publics d’enseignement et de recherche. L’Université de Bretagne Occidentale est implantée à Brest et dans d’autres villes bretonnes. IMT Atlantique, grande école d’ingénieurs tournée vers le numérique, l’énergie et l’environnement, annonce un campus brestois ; l’ENSTA en fait autant. Le Pôle Mer Bretagne Atlantique, consacré à la mer, programme des rencontres à Brest. Nous ne sommes liés à aucun d’eux : leurs sites officiels, à la date de consultation, fournissent seuls ces informations.",
    zone: "Brest Métropole est la plus compacte de nos fiches : 8 communes seulement, pour 215 278 habitants. Elles s’appellent Bohars, Gouesnou, Guilers, Guipavas, Le Relecq-Kerhuon, Plougastel-Daoulas, Plouzané et Brest. Chaque Journée IA a lieu chez le client, sans que nous disposions d’un local en Bretagne. Un dirigeant de Plougastel-Daoulas suit ainsi le même programme que celui d’un cabinet du centre brestois, préparé avec lui au préalable.",
  },
  faqLocale: [
    {
      q: "Quelles écoles brestoises sont repérées sur cette page ?",
      a: "L’Université de Bretagne Occidentale, IMT Atlantique et l’ENSTA, trois établissements qui annoncent un campus à Brest, auxquels s’ajoute le Pôle Mer Bretagne Atlantique. Leurs sites officiels, à la date de consultation, servent de source. Nous ne sommes ni partenaires ni prescripteurs de ces institutions : les liens sont donnés pour vous laisser vérifier.",
    },
    {
      q: "Venez-vous à Guipavas, Plouzané ou Plougastel-Daoulas ?",
      a: "Oui, aucune des 8 communes de Brest Métropole n’est laissée de côté, de Bohars au Relecq-Kerhuon. Faute de local breton, nous venons dans vos murs. Adresse et date se règlent lors d’un entretien gratuit de 45 minutes, qui n’engage à rien et précède la réservation éventuelle d’une journée.",
    },
    {
      q: "Le commerce domine-t-il l’emploi brestois ?",
      a: "En nombre d’établissements, oui : 798 selon l’Urssaf, devant le pôle scientifique et technique (689). En emploi, la santé, l’enseignement et l’administration côté privé pèsent 8 977 salariés pour 434 établissements. Votre secteur compte moins que vos tâches : la journée part de vos dossiers à vous.",
    },
  ],
  identite: {
    consulteLe: "2026-12-03",
    paragraphes: [
      {
        texte:
          "Les Fêtes maritimes internationales de Brest ont lieu tous les quatre ans depuis 1992 ; la dernière édition s’est tenue du 12 au 17 juillet 2024 dans la rade, et la ville s’organise autour du port et de la mer comme elle le fait tout au long de l’année.",
        sources: [
          "https://www.mer.gouv.fr/embarquez-pour-les-fetes-maritimes-de-brest",
        ],
      },
      {
        texte:
          "Le pont de Recouvrance, pont levant au-dessus de la Penfeld, relie le centre à Recouvrance, quartier qui fait face au château, et sert de repère à qui traverse Brest pour aller d’un rendez-vous à l’autre.",
        sources: [
          "https://brest.fr/sites/default/files/media/document/brest_metropole_vah_parcours4_recouvrance.pdf",
        ],
      },
      {
        texte:
          "Le château de Brest, forteresse remaniée au fil des siècles, abrite la Préfecture maritime et, depuis 1955, le musée national de la Marine, dont les collections racontent la marine et l’arsenal de Brest.",
        sources: [
          "https://www.brest-metropole-tourisme.fr/en/explorer-brest-metropole/nos-tops/plongee-dans-lhistoire-de-brest-5-sites-a-decouvrir/",
          "https://www.brest-metropole-tourisme.fr/en/explorer-brest-metropole/nos-incontournables/le-musee-national-de-la-marine/",
        ],
      },
    ],
  },
};
