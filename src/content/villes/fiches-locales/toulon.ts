// Fiche locale Toulon : chiffres Urssaf (open.urssaf.fr) et geo.api.gouv.fr relevés le 2026-12-02.
// Aucun chiffre sans source (voir les champs url*) ; la prose ne reprend que ces champs.
import type { FicheLocale } from "./types";

export const FICHE_TOULON: FicheLocale = {
  slug: "toulon",
  nomVille: "Toulon",
  dateFiche: "2026-12-02",
  population: {
    valeur: 179116,
    source: "INSEE, population municipale, via geo.api.gouv.fr",
    url: "https://geo.api.gouv.fr/communes/83137?fields=nom,population,epci",
    consulteLe: "2026-12-02",
  },
  epci: {
    nom: "Métropole Toulon-Provence-Méditerranée",
    code: "248300543",
    population: 450549,
    nombreCommunes: 12,
    source: "geo.api.gouv.fr (intercommunalités)",
    url: "https://geo.api.gouv.fr/epcis/248300543/communes?fields=nom,code,population",
    urlPopulation: "https://geo.api.gouv.fr/epcis/248300543?fields=nom,population",
    communes: [
      "Carqueiranne",
      "Hyères",
      "La Crau",
      "La Garde",
      "La Seyne-sur-Mer",
      "La Valette-du-Var",
      "Le Pradet",
      "Le Revest-les-Eaux",
      "Ollioules",
      "Saint-Mandrier-sur-Mer",
      "Six-Fours-les-Plages",
      "Toulon",
    ],
    consulteLe: "2026-12-02",
  },
  entreprises: {
    millesime: 2025,
    perimetre: "commune",
    etablissements: 4030,
    salaries: 35146,
    urlTotal:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&where=code_commune%20in%20(%2283137%22)",
    urlSecteurs:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=secteur_na17%2C%20sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&group_by=secteur_na17&order_by=e%20desc&where=code_commune%20in%20(%2283137%22)&limit=20",
    source:
      "Urssaf, établissements employeurs et effectifs salariés du secteur privé, par commune et APE (au 31/12/2025)",
    consulteLe: "2026-12-02",
    secteurs: [
      {
        code: "GZ",
        libelle: "Commerce",
        etablissements: 750,
        salaries: 4058,
      },
      {
        code: "MN",
        libelle: "Activités scientifiques, techniques et services administratifs",
        etablissements: 726,
        salaries: 5173,
      },
      {
        code: "OQ",
        libelle: "Administration, enseignement, santé et action sociale (part privée)",
        etablissements: 548,
        salaries: 10224,
      },
      {
        code: "IZ",
        libelle: "Hébergement et restauration",
        etablissements: 519,
        salaries: 2895,
      },
    ],
    infoCom: {
      etablissements: 80,
      salaries: 690,
    },
    extras: {
      transports: {
        etablissements: 2,
        salaries: 2230,
      },
      agroalimentaire: {
        etablissements: 87,
        salaries: 520,
      },
    },
  },
  institutions: [
    {
      nom: "Université de Toulon",
      categorie: "universite",
      url: "https://www.univ-tln.fr/",
      role: "université du Var",
      consulteLe: "2026-12-02",
    },
    {
      nom: "Pôle Mer Méditerranée",
      categorie: "pole",
      url: "https://polemermediterranee.com/",
      role: "pôle qui soutient les projets de l’économie maritime et littorale",
      consulteLe: "2026-12-02",
    },
    {
      nom: "ISEN Méditerranée",
      categorie: "ecole",
      url: "https://isen-mediterranee.fr/",
      role: "école d’ingénieurs du numérique, à Marseille et à Toulon",
      consulteLe: "2026-12-02",
    },
  ],
  prose: {
    tissu:
      "À Toulon, l’Urssaf recense 4 030 établissements employeurs privés et 35 146 salariés au 31 décembre 2025. Le commerce devance ici les activités scientifiques et techniques (750 contre 726). La part privée de l’administration, de l’enseignement et de la santé, avec 548 établissements, emploie 10 224 salariés, plus du double du commerce. L’hébergement-restauration suit avec 519 établissements, loin devant l’information et la communication (80).",
    ecosysteme:
      "La mer donne son ton à l’écosystème : le Pôle Mer Méditerranée soutient les projets de l’économie maritime et littorale. Pour se former, on y trouve l’Université de Toulon et ISEN Méditerranée, école d’ingénieurs du numérique qui a aussi un site à Marseille. Nous ne mentionnons aucune société privée ; ces trois noms sont des balises, sans engagement entre eux et nous.",
    zone: "La métropole Toulon-Provence-Méditerranée rassemble 12 communes et 450 549 habitants : Carqueiranne, Hyères, La Crau, La Garde, La Seyne-sur-Mer, entre autres. L’intervention a lieu chez le client, qu’il se trouve sur le port, en zone d’activité ou en bordure de littoral. Nous ne possédons aucun bureau varois ; un échange vidéo de 45 minutes, gratuit, précède toute décision.",
  },
  faqLocale: [
    {
      q: "Le commerce domine-t-il vraiment à Toulon ?",
      a: "Selon l’Urssaf au 31 décembre 2025, oui pour le nombre d’établissements : 750 commerces contre 726 établissements scientifiques et techniques. En revanche, le bloc administration-enseignement-santé du privé emploie 10 224 salariés. Cet écart entre nombre d’établissements et nombre d’emplois montre pourquoi nous ne raisonnons pas par moyenne : la journée part de votre organisation.",
    },
    {
      q: "Est-ce possible à Hyères ou à La Seyne-sur-Mer ?",
      a: "Ces deux communes, comme La Garde, La Crau et Carqueiranne, appartiennent aux 12 de la métropole toulonnaise et sont donc concernées. Personne ne vous demande de vous rendre dans une agence : il n’y en a aucune dans le Var. L’adresse et la date sortent du premier échange vidéo gratuit de 45 minutes.",
    },
    {
      q: "Que dit-on de l’économie maritime à Toulon ?",
      a: "Le Pôle Mer Méditerranée, qui soutient les projets maritimes et littoraux, est cité comme repère. Les statistiques de l’Urssaf, elles, ne forment pas de ligne maritime : on y voit 2 établissements de matériels de transport employant 2 230 salariés. Que vous soyez sur un quai ou dans un cabinet comptable, le contenu de la journée reste le même.",
    },
  ],
  identite: {
    consulteLe: "2026-12-03",
    paragraphes: [
      {
        texte:
          "Le cours Lafayette aligne son marché provençal sur un kilomètre d’étals de fruits, de légumes, de fleurs et de textiles, un passage obligé avant d’ouvrir boutique ou atelier. La place Puget porte le nom du sculpteur toulonnais Pierre Puget et garde la fontaine des Trois-Dauphins, datée de 1782. L’Opéra de Toulon, élevé entre 1856 et 1862 sur les plans de Léon Feuchère, complète ce centre-ville où se croisent commerçants, artisans et dirigeants de petites structures.",
        sources: [
          "https://provence-alpes-cotedazur.com/decouvrir/villes/var/toulon/marches/",
          "https://provence-alpes-cotedazur.com/en/things-to-do/events/all-events/provence-market-on-cours-lafayette-toulon-food-non-food-toulon-en-2873378/",
          "https://provence-alpes-cotedazur.com/en/things-to-do/culture-and-heritage/places/place-puget-toulon-en-5003207/",
          "https://provence-alpes-cotedazur.com/en/things-to-do/culture-and-heritage/places/fountain-of-the-three-dolphins-toulon-en-5018911",
          "https://provence-alpes-cotedazur.com/que-faire/culture-et-patrimoine/lieux/opera-tpm-toulon-fr-2854548/",
        ],
      },
      {
        texte:
          "Autour de la rade, la mer structure le décor. Le Musée national de la Marine, ouvert en 1814 sur le site de l’arsenal, fut le premier musée maritime de France. Le téléphérique du Faron, construit en 1958, mène à un sommet de 584 m qui domine la ville. Quant au Pôle Mer Méditerranée, labellisé par l’État en juillet 2005, il fédère autour du Technopôle de la Mer les acteurs de l’économie maritime et littorale, un réseau que beaucoup de dirigeants du bassin côtoient.",
        sources: [
          "https://musee-marine.fr/fileadmin/user_upload/_Generique_/Ressources/plan_de_visite/marine-brochures-toulon.pdf",
          "https://provence-alpes-cotedazur.com/que-faire/detente-et-loisirs/toutes-les-activites-detente-et-loisirs/telepherique-du-mont-faron-toulon-fr-2856538/",
          "https://www.entreprises.gouv.fr/fr/innovation/poles-de-competitivite/pole-mer-mediterranee",
        ],
      },
      {
        texte:
          "Hors de Toulon, deux repères du territoire. L’appellation Bandol (AOC) couvre huit communes varoises, dont Ollioules, et fait du mourvèdre son cépage phare, de 50 à 95 % de l’encépagement des rouges. À Hyères, commune de la métropole, les salins des Pesquiers appartiennent au Conservatoire du littoral depuis 2001 et sont gérés par la Métropole TPM, dont l’équipe récolte à la main la fleur de sel offerte lors de la Fête du sel.",
        sources: [
          "https://www.inao.gouv.fr/node/32983/printable/pdf",
          "https://extranet.inao.gouv.fr/fichier/PNO2024AOPBandol.pdf",
          "https://metropoletpm.fr/sites/default/files/depliant_mecenat_salins_des_pesquiers.pdf",
          "https://metropoletpm.fr/sites/default/files/2026-08/programme-fete-du-sel-2026.pdf",
        ],
      },
    ],
  },
};
