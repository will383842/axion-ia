// Fiche locale Nantes : chiffres Urssaf (open.urssaf.fr) et geo.api.gouv.fr relevés le 2026-11-18 ; institutions et textes revus le 2026-12-02.
// Aucun chiffre sans source (voir les champs url*) ; la prose ne reprend que ces champs.
import type { FicheLocale } from "./types";

export const FICHE_NANTES: FicheLocale = {
  slug: "nantes",
  nomVille: "Nantes",
  dateFiche: "2026-12-02",
  population: {
    valeur: 327734,
    source: "INSEE, population municipale, via geo.api.gouv.fr",
    url: "https://geo.api.gouv.fr/communes/44109?fields=nom,population,epci",
    consulteLe: "2026-11-18",
  },
  epci: {
    nom: "Nantes Métropole",
    code: "244400404",
    population: 683981,
    nombreCommunes: 24,
    source: "geo.api.gouv.fr (intercommunalités)",
    url: "https://geo.api.gouv.fr/epcis/244400404/communes?fields=nom,code,population",
    urlPopulation: "https://geo.api.gouv.fr/epcis/244400404?fields=nom,population",
    communes: [
      "Basse-Goulaine",
      "Bouaye",
      "Bouguenais",
      "Brains",
      "Carquefou",
      "Couëron",
      "Indre",
      "La Chapelle-sur-Erdre",
      "La Montagne",
      "Le Pellerin",
      "Les Sorinières",
      "Mauves-sur-Loire",
      "Nantes",
      "Orvault",
      "Rezé",
      "Saint-Aignan-Grandlieu",
      "Saint-Herblain",
      "Saint-Jean-de-Boiseau",
      "Saint-Léger-les-Vignes",
      "Saint-Sébastien-sur-Loire",
      "Sainte-Luce-sur-Loire",
      "Sautron",
      "Thouaré-sur-Loire",
      "Vertou",
    ],
    consulteLe: "2026-11-18",
  },
  entreprises: {
    millesime: 2025,
    perimetre: "commune",
    etablissements: 10028,
    salaries: 133493,
    urlTotal:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&where=code_commune%20in%20(%2244109%22)",
    urlSecteurs:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=secteur_na17%2C%20sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&group_by=secteur_na17&order_by=e%20desc&where=code_commune%20in%20(%2244109%22)&limit=20",
    source:
      "Urssaf, établissements employeurs et effectifs salariés du secteur privé, par commune et APE (au 31/12/2025)",
    consulteLe: "2026-11-18",
    secteurs: [
      {
        code: "MN",
        libelle: "Activités scientifiques, techniques et services administratifs",
        etablissements: 2475,
        salaries: 29801,
      },
      {
        code: "GZ",
        libelle: "Commerce",
        etablissements: 1493,
        salaries: 11085,
      },
      {
        code: "RU",
        libelle: "Autres activités de services",
        etablissements: 1367,
        salaries: 7488,
      },
      {
        code: "IZ",
        libelle: "Hébergement et restauration",
        etablissements: 1161,
        salaries: 7471,
      },
    ],
    infoCom: {
      etablissements: 719,
      salaries: 19317,
    },
    extras: {
      transports: {
        etablissements: 5,
        salaries: 63,
      },
      agroalimentaire: {
        etablissements: 157,
        salaries: 1372,
      },
    },
  },
  institutions: [
    {
      nom: "Nantes Université",
      categorie: "universite",
      url: "https://www.univ-nantes.fr/",
      role: "université nantaise",
      consulteLe: "2026-12-02",
    },
    {
      nom: "Pôle EMC2",
      categorie: "pole",
      url: "https://www.pole-emc2.fr/",
      role: "pôle qui accompagne le montage de projets innovants pour la transformation industrielle",
      consulteLe: "2026-12-02",
    },
    {
      nom: "Atlanpole",
      categorie: "technopole",
      url: "https://www.atlanpole.fr/",
      role: "accompagnement des chercheurs et des entrepreneurs, de la pré-incubation à l’accélération",
      consulteLe: "2026-12-02",
    },
  ],
  prose: {
    tissu:
      "Nantes affiche 10 028 établissements employeurs privés et 133 493 salariés au 31 décembre 2025 (Urssaf). Le contraste entre secteurs frappe : les activités scientifiques, techniques et administratives rassemblent 2 475 établissements et 29 801 salariés, près de trois fois les salariés du commerce (11 085, pour 1 493 établissements). L’hébergement-restauration emploie 7 471 personnes dans 1 161 établissements, les autres services 7 488 dans 1 367. Autre particularité nantaise : l’information et la communication occupent 19 317 salariés dans 719 établissements, soit plus que le commerce malgré un nombre d’établissements bien inférieur ; l’agroalimentaire compte 157 établissements et 1 372 salariés.",
    ecosysteme:
      "Trois organismes situent Nantes. Nantes Université, qui présente ses formations, ses laboratoires et la vie de ses campus. Atlanpole, qui s’adresse aux chercheurs, entrepreneurs et dirigeants, de la pré-incubation à l’accélération, à Nantes et en Pays de la Loire. Le pôle EMC2, qui soutient les entreprises dans le montage de projets innovants pour la transformation industrielle. Rien de plus que ce que disent leurs sites : nous les avons lus avant de publier, aucun partenariat n’existe, et nulle marque n’est citée pour éviter toute fausse référence.",
    zone: "Nantes Métropole réunit 24 communes et 683 981 habitants, de Rezé à Carquefou, avec Saint-Herblain, Vertou, Orvault, Bouguenais, Couëron, La Chapelle-sur-Erdre et Sainte-Luce-sur-Loire. Nous ne tenons pas d’agence à Nantes : l’audit et la formation se déroulent dans vos locaux. Le jour, l’adresse et l’effectif se calent pendant le Diagnostic IA, 45 minutes sans frais. Compter de 2 à 4 h d’audit selon l’entreprise, puis 4 h de formation, 15 personnes au plus.",
  },
  faqLocale: [
    {
      q: "Les bureaux dominent-ils vraiment à Nantes ?",
      a: "Les chiffres le suggèrent : 2 475 établissements d’activités scientifiques, techniques et administratives pour 29 801 salariés, contre 1 493 commerces et 11 085 salariés. L’information et la communication, avec 719 établissements, comptent 19 317 salariés. Ces équipes manipulent des courriels, des dossiers, des devis et des comptes rendus toute la journée, là où l’IA générative a de la matière à traiter, du tri au résumé.",
    },
    {
      q: "La journée est-elle possible à Saint-Herblain, Rezé ou Vertou ?",
      a: "Oui, partout dans les 24 communes de Nantes Métropole, de Basse-Goulaine à Vertou, y compris Carquefou, Orvault, Bouguenais ou Thouaré-sur-Loire. Aucune agence nantaise n’existe : le matin d’audit comme l’après-midi de formation ont lieu chez vous. Avant de réserver, la conversation de 45 minutes, sans frais, arrête la date et l’adresse ; rien ne vous est demandé tant que vous n’avez pas décidé.",
    },
    {
      q: "Atlanpole et le pôle EMC2 sont-ils vos partenaires ?",
      a: "Non. Atlanpole, qui épaule chercheurs et entrepreneurs de la pré-incubation à l’accélération, et le pôle EMC2, tourné vers la transformation industrielle, figurent ici comme repères, avec Nantes Université. Aucun accord n’a été passé avec eux, et nous ne citons aucune entreprise. Chaque site officiel, relu avant publication, est listé en pied de page, daté du jour de la relecture.",
    },
  ],
  identite: {
    consulteLe: "2026-12-03",
    paragraphes: [
      {
        texte:
          "Le dimanche matin, les Nantais se retrouvent au marché de Talensac, que Le Voyage à Nantes présente comme le plus ancien et le plus important de la ville ; les étals de poissons et de fruits de mer y sont réputés, et l’on peut s’y arrêter pour un verre de muscadet. Le muscadet Sèvre et Maine vient du vignoble situé au sud-est de Nantes : l’AOC a été reconnue par un décret du 14 novembre 1936.",
        sources: [
          "https://www.levoyageanantes.fr/lieux/marche-de-talensac/",
          "https://extranet.inao.gouv.fr/fichier/2e-PRJ-CDC-Muscadet-Sevre-et-Maine-post-CE.pdf",
        ],
      },
      {
        texte:
          "L’île de Nantes occupe d’anciens chantiers navals, où Les Machines de l’île ont ouvert en 2007 ; le Grand Éléphant, haut de 12 mètres, symbolise la ville depuis cette date. Plus près du centre, le passage Pommeraye, construit entre 1840 et 1843 et classé monument historique en 1976, distribue ses galeries autour d’un escalier monumental, sous une grande verrière.",
        sources: [
          "https://lesmachines-nantes.fr/en/discover/the-grand-elephant",
          "https://metropole.nantes.fr/carnet-de-balades-les-machines-de-l-ile-a-nantes",
          "https://patrimonia.nantes.fr/home/decouvrir/themes-et-quartiers/passage-pommeraye.html",
          "https://www.culture.gouv.fr/fr/regions/drac-pays-de-la-loire/actualite2/Passage-Pommeraye",
        ],
      },
      {
        texte:
          "Le Petit-Beurre est né à Nantes : selon Nantes Métropole, Louis Lefèvre-Utile a donné une dimension industrielle à la biscuiterie familiale avec le Petit-Beurre et la Paille d’Or. L’ancienne usine LU abrite aujourd’hui le Lieu Unique, ouvert le 1er janvier 2000 comme scène nationale. Au château des ducs de Bretagne, bâti à la fin du XVᵉ siècle par François II puis par sa fille Anne, le musée d’histoire retrace la ville depuis ses origines.",
        sources: [
          "https://metropole.nantes.fr/actualites/notre-histoire-la-saga-de-l-agroalimentaire-nantais",
          "https://lelieuunique.com/histoire",
          "https://patrimonia.nantes.fr/fiches-encyclopediques/tour-lu/",
          "https://www.chateaunantes.fr/en/the-castle-2/history/",
        ],
      },
    ],
  },
};
