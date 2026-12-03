// Fiche locale Dijon : chiffres Urssaf (open.urssaf.fr) et geo.api.gouv.fr relevés le 2026-12-02.
// Aucun chiffre sans source (voir les champs url*) ; la prose ne reprend que ces champs.
import type { FicheLocale } from "./types";

export const FICHE_DIJON: FicheLocale = {
  slug: "dijon",
  nomVille: "Dijon",
  dateFiche: "2026-12-02",
  population: {
    valeur: 161830,
    source: "INSEE, population municipale, via geo.api.gouv.fr",
    url: "https://geo.api.gouv.fr/communes/21231?fields=nom,population,epci",
    consulteLe: "2026-12-02",
  },
  epci: {
    nom: "Dijon Métropole",
    code: "242100410",
    population: 261178,
    nombreCommunes: 23,
    source: "geo.api.gouv.fr (intercommunalités)",
    url: "https://geo.api.gouv.fr/epcis/242100410/communes?fields=nom,code,population",
    urlPopulation: "https://geo.api.gouv.fr/epcis/242100410?fields=nom,population",
    communes: [
      "Ahuy",
      "Bressey-sur-Tille",
      "Bretenière",
      "Chenôve",
      "Chevigny-Saint-Sauveur",
      "Corcelles-les-Monts",
      "Daix",
      "Dijon",
      "Fénay",
      "Flavignerot",
      "Fontaine-lès-Dijon",
      "Hauteville-lès-Dijon",
      "Longvic",
      "Magny-sur-Tille",
      "Marsannay-la-Côte",
      "Neuilly-Crimolois",
      "Ouges",
      "Perrigny-lès-Dijon",
      "Plombières-lès-Dijon",
      "Quetigny",
      "Saint-Apollinaire",
      "Sennecey-lès-Dijon",
      "Talant",
    ],
    consulteLe: "2026-12-02",
  },
  entreprises: {
    millesime: 2025,
    perimetre: "commune",
    etablissements: 4949,
    salaries: 58919,
    urlTotal:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&where=code_commune%20in%20(%2221231%22)",
    urlSecteurs:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=secteur_na17%2C%20sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&group_by=secteur_na17&order_by=e%20desc&where=code_commune%20in%20(%2221231%22)&limit=20",
    source:
      "Urssaf, établissements employeurs et effectifs salariés du secteur privé, par commune et APE (au 31/12/2025)",
    consulteLe: "2026-12-02",
    secteurs: [
      {
        code: "MN",
        libelle: "Activités scientifiques, techniques et services administratifs",
        etablissements: 983,
        salaries: 11667,
      },
      {
        code: "GZ",
        libelle: "Commerce",
        etablissements: 927,
        salaries: 6994,
      },
      {
        code: "RU",
        libelle: "Autres activités de services",
        etablissements: 646,
        salaries: 3285,
      },
      {
        code: "OQ",
        libelle: "Administration, enseignement, santé et action sociale (part privée)",
        etablissements: 607,
        salaries: 12544,
      },
    ],
    infoCom: {
      etablissements: 142,
      salaries: 2642,
    },
    extras: {
      transports: {
        etablissements: 3,
        salaries: 121,
      },
      agroalimentaire: {
        etablissements: 96,
        salaries: 825,
      },
    },
  },
  institutions: [
    {
      nom: "Université Bourgogne Europe",
      categorie: "universite",
      url: "https://www.ube.fr/",
      role: "université bourguignonne",
      consulteLe: "2026-12-02",
    },
    {
      nom: "Vitagora",
      categorie: "pole",
      url: "https://www.vitagora.com/",
      role: "cluster agroalimentaire et d’innovation",
      consulteLe: "2026-12-02",
    },
    {
      nom: "L’Institut Agro Dijon",
      categorie: "ecole",
      url: "https://institut-agro-dijon.fr/",
      role: "établissement d’enseignement supérieur agronomique",
      consulteLe: "2026-12-02",
    },
    {
      nom: "BSB",
      categorie: "ecole",
      url: "https://www.bsb-education.com/fr",
      role: "grande école de management à Dijon et à Lyon",
      consulteLe: "2026-12-02",
    },
  ],
  prose: {
    tissu:
      "Dijon dénombre 4 949 établissements employeurs privés et 58 919 salariés (Urssaf, 31 décembre 2025). Les activités scientifiques et techniques mènent avec 983 établissements, talonnées par le commerce (927). Puis viennent les autres services (646) et la part privée de l’administration, de l’enseignement et de la santé (607), premier employeur de ces quatre secteurs avec 12 544 salariés. À côté, les 96 établissements agroalimentaires font travailler 825 personnes.",
    ecosysteme:
      "Côté formation, Dijon aligne l’Université Bourgogne Europe, l’Institut Agro Dijon (enseignement supérieur agronomique) et BSB, grande école de management implantée à Dijon et à Lyon. Côté filière, Vitagora se définit sur son site comme un cluster agroalimentaire et d’innovation. Aucun de ces quatre noms ne désigne un partenaire commercial : ce sont des points de repère lus sur des sites publics.",
    zone: "Dijon Métropole réunit 23 communes et 261 178 habitants, d’Ahuy à Chevigny-Saint-Sauveur en passant par Chenôve et Bressey-sur-Tille. Que votre équipe travaille au centre ou en périphérie, c’est elle qui reçoit : audit le matin, atelier l’après-midi, chez vous et non dans une agence dijonnaise, puisqu’il n’en existe aucune. Le lieu se choisit au premier échange.",
  },
  faqLocale: [
    {
      q: "Quelle place tient l’agroalimentaire dans l’économie dijonnaise ?",
      a: "Les chiffres de l’Urssaf montrent 96 établissements agroalimentaires pour 825 salariés, sur un total de 4 949 établissements. C’est une présence nette sans être majoritaire : les services scientifiques et techniques restent devant. Vitagora, cluster de la filière, sert de repère local. Pour une conserverie comme pour un cabinet d’avocats, la journée s’appuie sur vos propres documents.",
    },
    {
      q: "Une entreprise de Chenôve ou d’Ahuy peut-elle réserver ?",
      a: "Oui. Les 23 communes de la métropole dijonnaise sont couvertes, Chenôve, Ahuy et Chevigny-Saint-Sauveur comprises. Il n’y a aucune agence locale : l’équipe se rend dans vos locaux, après un premier échange gratuit de 45 minutes qui arrête la date et l’adresse. Rien n’est facturé avant ce moment, et le programme est identique d’une ville à l’autre.",
    },
    {
      q: "Quelles écoles et universités entourent Dijon ?",
      a: "D’après leurs sites officiels : l’Université Bourgogne Europe, l’Institut Agro Dijon et BSB, école de management présente à Dijon et à Lyon. S’y ajoute le cluster Vitagora. Ces organismes publics ou associatifs ne travaillent pas avec nous ; les liens vers leurs sites, datés de leur consultation, sont regroupés en fin de page pour que vous jugiez par vous-même.",
    },
  ],
  identite: {
    consulteLe: "2026-12-03",
    paragraphes: [
      {
        texte:
          "Le cassis de Dijon est une indication géographique : cette crème de cassis, obtenue par macération à froid de baies entières dans de l’alcool agricole, ne peut être élaborée que sur la seule commune de Dijon. La moutarde, elle, porte l’IGP Moutarde de Bourgogne, et non « de Dijon » : ses graines et son vin blanc viennent de Bourgogne. Ici, on tient aux mots exacts, et une offre ou une fiche produit y gagne à l’être aussi.",
        sources: [
          "https://www.inao.gouv.fr/node/38428/printable/pdf",
          "https://extranet.inao.gouv.fr/fichier/CDCMoutardeDeBourgogne-210308.pdf",
        ],
      },
      {
        texte:
          "La Cité internationale de la gastronomie et du vin a ouvert le 6 mai 2022 et installe dans l’ancien hôpital général, avec la Chapelle des Climats, une vitrine de la table et du vignoble. Les Climats du vignoble de Bourgogne, inscrits à l’UNESCO en 2015, commencent aux portes de la ville : le site classé s’étire de Chenôve à Premeaux-Prissey, au sud de Dijon. Côté fabrication, Mulot & Petitjean, maison de pain d’épices fondée en 1796 et labellisée Entreprise du Patrimoine Vivant en 2012, reste un repère dijonnais.",
        sources: [
          "https://www.banquedesterritoires.fr/la-cite-internationale-de-la-gastronomie-et-du-vin-de-dijon-ouvre-le-6-mai-2022",
          "https://whc.unesco.org/fr/list/1425/",
          "https://www.bourgogne-franche-comte.developpement-durable.gouv.fr/IMG/pdf/cp_cote_de_nuits_vf.pdf",
          "https://en.destinationdijon.com/tasting-local-products/mulot-et-petitjean/",
        ],
      },
    ],
  },
};
