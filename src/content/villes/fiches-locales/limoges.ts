// Fiche locale Limoges : chiffres Urssaf (open.urssaf.fr) et geo.api.gouv.fr relevés le 2026-12-02.
// Aucun chiffre sans source (voir les champs url*) ; la prose ne reprend que ces champs.
import type { FicheLocale } from "./types";

export const FICHE_LIMOGES: FicheLocale = {
  slug: "limoges",
  nomVille: "Limoges",
  dateFiche: "2026-12-02",
  population: {
    valeur: 129937,
    source: "INSEE, population municipale, via geo.api.gouv.fr",
    url: "https://geo.api.gouv.fr/communes/87085?fields=nom,population,epci",
    consulteLe: "2026-12-02",
  },
  epci: {
    nom: "CU Limoges Métropole",
    code: "248719312",
    population: 207707,
    nombreCommunes: 20,
    source: "geo.api.gouv.fr (intercommunalités)",
    url: "https://geo.api.gouv.fr/epcis/248719312/communes?fields=nom,code,population",
    urlPopulation: "https://geo.api.gouv.fr/epcis/248719312?fields=nom,population",
    communes: [
      "Aureil",
      "Boisseuil",
      "Bonnac-la-Côte",
      "Chaptelat",
      "Condat-sur-Vienne",
      "Couzeix",
      "Eyjeaux",
      "Feytiat",
      "Isle",
      "Le Palais-sur-Vienne",
      "Le Vigen",
      "Limoges",
      "Panazol",
      "Peyrilhac",
      "Rilhac-Rancon",
      "Saint-Gence",
      "Saint-Just-le-Martel",
      "Solignac",
      "Verneuil-sur-Vienne",
      "Veyrac",
    ],
    consulteLe: "2026-12-02",
  },
  entreprises: {
    millesime: 2025,
    perimetre: "commune",
    etablissements: 4205,
    salaries: 52088,
    urlTotal:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&where=code_commune%20in%20(%2287085%22)",
    urlSecteurs:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=secteur_na17%2C%20sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&group_by=secteur_na17&order_by=e%20desc&where=code_commune%20in%20(%2287085%22)&limit=20",
    source:
      "Urssaf, établissements employeurs et effectifs salariés du secteur privé, par commune et APE (au 31/12/2025)",
    consulteLe: "2026-12-02",
    secteurs: [
      {
        code: "GZ",
        libelle: "Commerce",
        etablissements: 924,
        salaries: 8756,
      },
      {
        code: "MN",
        libelle: "Activités scientifiques, techniques et services administratifs",
        etablissements: 805,
        salaries: 9557,
      },
      {
        code: "RU",
        libelle: "Autres activités de services",
        etablissements: 506,
        salaries: 2067,
      },
      {
        code: "IZ",
        libelle: "Hébergement et restauration",
        etablissements: 447,
        salaries: 3192,
      },
      {
        code: "OQ",
        libelle: "Administration, enseignement, santé et action sociale (part privée)",
        etablissements: 420,
        salaries: 9231,
      },
    ],
    infoCom: {
      etablissements: 89,
      salaries: 1397,
    },
    extras: {
      transports: {
        etablissements: 4,
        salaries: 983,
      },
      agroalimentaire: {
        etablissements: 76,
        salaries: 826,
      },
    },
  },
  institutions: [
    {
      nom: "Université de Limoges",
      categorie: "universite",
      url: "https://www.unilim.fr/",
      role: "université qui regroupe facultés, écoles et instituts",
      consulteLe: "2026-12-02",
    },
    {
      nom: "ENSIL-ENSCI",
      categorie: "ecole",
      url: "https://www.ensil-ensci.unilim.fr/",
      role: "école publique et transdisciplinaire d’ingénierie de Limoges",
      consulteLe: "2026-12-02",
    },
    {
      nom: "ESTER Technopole",
      categorie: "technopole",
      url: "https://www.ester-technopole.org/",
      role: "technopole qui se présente comme un écosystème au service des entreprises et de l’innovation",
      consulteLe: "2026-12-02",
    },
  ],
  prose: {
    tissu:
      "Limoges pèse 4 205 employeurs du secteur privé, soit 52 088 salariés à la fin de 2025 d’après l’Urssaf. Le commerce domine avec 924 établissements, devant le pôle scientifique et technique (805), les autres services (506) et l’hébergement-restauration (447). Le pôle santé-enseignement du privé réunit 420 établissements et 9 231 salariés, un niveau comparable à celui du commerce (8 756). Côté industrie, 76 établissements agroalimentaires et 4 établissements de matériels de transport, ces derniers employant 983 salariés.",
    ecosysteme:
      "Limoges s’appuie sur l’Université de Limoges, qui regroupe facultés, écoles et instituts, dont l’ENSIL-ENSCI, une école publique et transdisciplinaire d’ingénierie. ESTER Technopole se présente comme un écosystème au service des entreprises et de l’innovation, et son site affiche le logo de Limoges Métropole. Ces trois repères sont tirés de leurs pages officielles, à la date de consultation ; aucun accord ne nous lie à eux.",
    zone: "Limoges Métropole compte 207 707 habitants dans ses 20 communes, parmi lesquels Aureil, Chaptelat, Eyjeaux, Le Palais-sur-Vienne, Panazol, Saint-Gence et Verneuil-sur-Vienne. La journée se tient dans vos locaux, au centre de Limoges ou dans une commune voisine, puisque nous ne disposons d’aucune adresse en Limousin. Une entreprise de zone d’activités et un cabinet de centre-ville suivent la même trame, adaptée à leurs dossiers.",
  },
  faqLocale: [
    {
      q: "Limoges est-elle plus commerçante qu’industrielle ?",
      a: "D’après l’Urssaf, oui : 924 établissements de commerce et 805 d’activités scientifiques et techniques, contre 76 dans l’agroalimentaire. L’industrie se remarque par l’emploi : 4 établissements de matériels de transport emploient 983 salariés. Ce contraste ne modifie rien au déroulé de la journée, bâti sur vos propres tâches répétitives.",
    },
    {
      q: "Venez-vous à Panazol ou au Palais-sur-Vienne ?",
      a: "Oui, nous couvrons les 20 communes de Limoges Métropole, d’Aureil à Verneuil-sur-Vienne. Aucune adresse limousine n’est à rejoindre : c’est l’équipe qui vient jusqu’à vos bureaux ou votre atelier. Le entretien préalable gratuit de 45 minutes arrête le lieu, la date et la liste des participants.",
    },
    {
      q: "Qu’est-ce qui est cité comme repères publics à Limoges ?",
      a: "L’Université de Limoges, l’ENSIL-ENSCI, école publique d’ingénierie, et ESTER Technopole, qui se décrit comme un écosystème d’innovation. Ces formules viennent de leurs sites officiels. Nous ne touchons rien d’eux et ne les recommandons pas : leurs liens sont en bas de page, pour que vous lisiez vous-même leurs offres.",
    },
  ],
};
