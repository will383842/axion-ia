// Fiche locale Orléans : chiffres Urssaf (open.urssaf.fr) et geo.api.gouv.fr relevés le 2026-12-02.
// Aucun chiffre sans source (voir les champs url*) ; la prose ne reprend que ces champs.
import type { FicheLocale } from "./types";

export const FICHE_ORLEANS: FicheLocale = {
  slug: "orleans",
  nomVille: "Orléans",
  dateFiche: "2026-12-02",
  population: {
    valeur: 116357,
    source: "INSEE, population municipale, via geo.api.gouv.fr",
    url: "https://geo.api.gouv.fr/communes/45234?fields=nom,population,epci",
    consulteLe: "2026-12-02",
  },
  epci: {
    nom: "Orléans Métropole",
    code: "244500468",
    population: 297350,
    nombreCommunes: 22,
    source: "geo.api.gouv.fr (intercommunalités)",
    url: "https://geo.api.gouv.fr/epcis/244500468/communes?fields=nom,code,population",
    urlPopulation: "https://geo.api.gouv.fr/epcis/244500468?fields=nom,population",
    communes: [
      "Boigny-sur-Bionne",
      "Bou",
      "Chanteau",
      "Chécy",
      "Combleux",
      "Fleury-les-Aubrais",
      "Ingré",
      "La Chapelle-Saint-Mesmin",
      "Mardié",
      "Marigny-les-Usages",
      "Olivet",
      "Orléans",
      "Ormes",
      "Saint-Cyr-en-Val",
      "Saint-Denis-en-Val",
      "Saint-Hilaire-Saint-Mesmin",
      "Saint-Jean-de-Braye",
      "Saint-Jean-de-la-Ruelle",
      "Saint-Jean-le-Blanc",
      "Saint-Pryvé-Saint-Mesmin",
      "Saran",
      "Semoy",
    ],
    consulteLe: "2026-12-02",
  },
  entreprises: {
    millesime: 2025,
    perimetre: "commune",
    etablissements: 3509,
    salaries: 38524,
    urlTotal:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&where=code_commune%20in%20(%2245234%22)",
    urlSecteurs:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=secteur_na17%2C%20sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&group_by=secteur_na17&order_by=e%20desc&where=code_commune%20in%20(%2245234%22)&limit=20",
    source:
      "Urssaf, établissements employeurs et effectifs salariés du secteur privé, par commune et APE (au 31/12/2025)",
    consulteLe: "2026-12-02",
    secteurs: [
      {
        code: "MN",
        libelle: "Activités scientifiques, techniques et services administratifs",
        etablissements: 711,
        salaries: 10290,
      },
      {
        code: "GZ",
        libelle: "Commerce",
        etablissements: 620,
        salaries: 3873,
      },
      {
        code: "RU",
        libelle: "Autres activités de services",
        etablissements: 493,
        salaries: 2265,
      },
      {
        code: "OQ",
        libelle: "Administration, enseignement, santé et action sociale (part privée)",
        etablissements: 434,
        salaries: 7145,
      },
      {
        code: "IZ",
        libelle: "Hébergement et restauration",
        etablissements: 402,
        salaries: 2716,
      },
    ],
    infoCom: {
      etablissements: 150,
      salaries: 2315,
    },
    extras: {
      transports: {
        etablissements: 0,
        salaries: 0,
      },
      agroalimentaire: {
        etablissements: 58,
        salaries: 499,
      },
    },
  },
  institutions: [
    {
      nom: "Université d’Orléans",
      categorie: "universite",
      url: "https://www.univ-orleans.fr/",
      role: "université orléanaise dont le site se présente comme une source de talents",
      consulteLe: "2026-12-02",
    },
    {
      nom: "Polytech Orléans",
      categorie: "ecole",
      url: "https://www.univ-orleans.fr/fr/polytech",
      role: "composante Polytech de l’Université d’Orléans",
      consulteLe: "2026-12-02",
    },
    {
      nom: "IUT d’Orléans",
      categorie: "ecole",
      url: "https://www.univ-orleans.fr/",
      role: "institut universitaire de technologie, composante de l’Université d’Orléans",
      consulteLe: "2026-12-02",
    },
  ],
  prose: {
    tissu:
      "L’Urssaf recense à Orléans, fin 2025, 38 524 salariés pour 3 509 employeurs du privé. Le pôle scientifique, technique et administratif est en tête avec 711 établissements et 10 290 salariés, loin devant le commerce (620 établissements, 3 873 salariés). Les autres services en comptent 493. Le champ santé-enseignement-action sociale du secteur privé réunit 434 établissements et 7 145 salariés, l’hébergement-restauration 402. L’information et la communication emploie 2 315 salariés dans 150 établissements ; l’agroalimentaire, 58 établissements.",
    ecosysteme:
      "Le repère public principal est l’Université d’Orléans, dont le site se présente comme une source de talents. Il liste parmi ses composantes Polytech Orléans et l’IUT d’Orléans, que nous reprenons ici comme deux entrées distinctes. La liste reste donc courte : elle se limite à ce que ce site officiel, lu à la date indiquée, permet de vérifier. Aucun partenariat n’existe entre ces composantes et nous.",
    zone: "Orléans Métropole rassemble 297 350 habitants dans 22 communes, de Boigny-sur-Bionne à Semoy, avec Chécy, Ingré, Marigny-les-Usages, Ormes, Saint-Hilaire-Saint-Mesmin et Saint-Jean-le-Blanc. Nous nous rendons dans vos locaux, au centre d’Orléans comme dans une commune de la couronne, sans disposer d’aucune adresse en région Centre. Un entretien gratuit précède la journée et en fixe le jour.",
  },
  faqLocale: [
    {
      q: "Orléans est-elle surtout une ville de services aux entreprises ?",
      a: "L’Urssaf le suggère : 711 établissements d’activités scientifiques, techniques et services administratifs, contre 620 pour le commerce, et 10 290 salariés pour le premier groupe. Cette dominante n’impose aucun programme type : la Journée IA part de vos tâches répétitives et aboutit à des cas d’usage classés par priorité.",
    },
    {
      q: "Intervenez-vous à Chécy, Ingré ou Semoy ?",
      a: "Oui : la métropole orléanaise rassemble 22 communes, de Boigny-sur-Bionne à Semoy, et nous les couvrons. Aucune adresse orléanaise n’est à rejoindre : l’équipe vient dans vos locaux. Date et lieu se fixent pendant un entretien gratuit de 45 minutes, sans obligation de réserver la journée ensuite.",
    },
    {
      q: "Quels repères publics sont indiqués pour Orléans ?",
      a: "L’Université d’Orléans, avec ses composantes Polytech Orléans et l’IUT d’Orléans, d’après son site officiel. La liste reste courte, faute d’autres sources que nous ayons pu vérifier. Aucun accord ne nous lie à ces institutions, et le lien daté placé en bas de page vous laisse consulter leur offre.",
    },
  ],
};
