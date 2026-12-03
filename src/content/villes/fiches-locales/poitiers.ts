// Fiche locale Poitiers : chiffres Urssaf (open.urssaf.fr) et geo.api.gouv.fr relevés le 2026-12-03.
// Aucun chiffre sans source (voir les champs url*) ; la prose ne reprend que ces champs.
import type { FicheLocale } from "./types";

export const FICHE_POITIERS: FicheLocale = {
  slug: "poitiers",
  nomVille: "Poitiers",
  dateFiche: "2026-12-03",
  population: {
    valeur: 89916,
    source: "INSEE, population municipale, via geo.api.gouv.fr",
    url: "https://geo.api.gouv.fr/communes/86194?fields=nom,population,epci",
    consulteLe: "2026-12-03",
  },
  epci: {
    nom: "CU du Grand Poitiers",
    code: "200069854",
    population: 197408,
    nombreCommunes: 40,
    source: "geo.api.gouv.fr (intercommunalités)",
    url: "https://geo.api.gouv.fr/epcis/200069854/communes?fields=nom,code,population",
    urlPopulation: "https://geo.api.gouv.fr/epcis/200069854?fields=nom,population",
    communes: [
      "Beaumont Saint-Cyr",
      "Biard",
      "Bignoux",
      "Bonnes",
      "Buxerolles",
      "Béruges",
      "Celle-Lévescault",
      "Chasseneuil-du-Poitou",
      "Chauvigny",
      "Cloué",
      "Coulombiers",
      "Croutelle",
      "Curzay-sur-Vonne",
      "Dissay",
      "Fontaine-le-Comte",
      "Jardres",
      "Jaunay-Marigny",
      "Jazeneuil",
      "La Chapelle-Moulière",
      "La Puye",
      "Lavoux",
      "Ligugé",
      "Liniers",
      "Lusignan",
      "Mignaloux-Beauvoir",
      "Migné-Auxances",
      "Montamisé",
      "Poitiers",
      "Pouillé",
      "Rouillé",
      "Saint-Benoît",
      "Saint-Georges-lès-Baillargeaux",
      "Saint-Julien-l'Ars",
      "Saint-Sauvant",
      "Sainte-Radégonde",
      "Sanxay",
      "Savigny-Lévescault",
      "Sèvres-Anxaumont",
      "Tercé",
      "Vouneuil-sous-Biard",
    ],
    consulteLe: "2026-12-03",
  },
  entreprises: {
    millesime: 2025,
    perimetre: "commune",
    etablissements: 2662,
    salaries: 29528,
    urlTotal:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&where=code_commune%20in%20%28%2286194%22%29",
    urlSecteurs:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=secteur_na17%2C%20sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&group_by=secteur_na17&order_by=e%20desc&where=code_commune%20in%20%28%2286194%22%29&limit=20",
    source:
      "Urssaf, établissements employeurs et effectifs salariés du secteur privé, par commune et APE (au 31/12/2025)",
    consulteLe: "2026-12-03",
    secteurs: [
      {
        code: "GZ",
        libelle: "Commerce",
        etablissements: 617,
        salaries: 5876,
      },
      {
        code: "MN",
        libelle: "Activités scientifiques, techniques et services administratifs",
        etablissements: 476,
        salaries: 4457,
      },
      {
        code: "RU",
        libelle: "Autres activités de services",
        etablissements: 423,
        salaries: 1859,
      },
      {
        code: "OQ",
        libelle: "Administration, enseignement, santé et action sociale (secteur privé)",
        etablissements: 291,
        salaries: 6052,
      },
      {
        code: "IZ",
        libelle: "Hébergement et restauration",
        etablissements: 267,
        salaries: 2249,
      },
      {
        code: "KZ",
        libelle: "Activités financières et d'assurance",
        etablissements: 181,
        salaries: 1718,
      },
      {
        code: "FZ",
        libelle: "Construction",
        etablissements: 111,
        salaries: 1522,
      },
    ],
    infoCom: {
      etablissements: 67,
      salaries: 775,
    },
    extras: {
      transports: {
        etablissements: 58,
        salaries: 2060,
      },
      agroalimentaire: {
        etablissements: 40,
        salaries: 355,
      },
    },
  },
  institutions: [
    {
      nom: "Université de Poitiers",
      categorie: "universite",
      url: "https://www.univ-poitiers.fr/?p=17860",
      role: "université implantée sur les campus du centre-ville, de Poitiers-Est et du Futuroscope",
      consulteLe: "2026-12-03",
    },
    {
      nom: "Technopole du Futuroscope",
      categorie: "technopole",
      url: "https://technopole-futuroscope.com/",
      role: "technopole accueillant un campus aéronautique et transport",
      consulteLe: "2026-12-03",
    },
    {
      nom: "ISAE-ENSMA",
      categorie: "ecole",
      url: "https://www.ensma.fr/en/aeronautical-campus/",
      role: "école nationale supérieure de mécanique et d’aérotechnique, associée à l’université et au CNRS dans le campus aéronautique et transport",
      consulteLe: "2026-12-03",
    },
  ],
  prose: {
    tissu:
      "Poitiers réunit 2 662 établissements employeurs privés pour 29 528 salariés d’après l’Urssaf à fin 2025. Le commerce arrive en tête par le nombre d’établissements (617), mais ce sont l’enseignement, la santé et l’action sociale privés qui emploient le plus : 6 052 salariés dans 291 établissements, devant le commerce (5 876). Les autres services comptent 423 établissements, l’hébergement-restauration 267, la finance et l’assurance 181 pour 1 718 salariés. La construction, avec 111 établissements, en emploie 1 522. Les transports pèsent 2 060 salariés dans 58 établissements, l’agroalimentaire 355 dans 40 : un tissu de proximité, très tourné vers les services.",
    ecosysteme:
      "L’Université de Poitiers indique sur son site s’implanter principalement dans le Grand Poitiers, sur les campus du centre-ville, de Poitiers-Est et du Futuroscope. Ce dernier site accueille la Technopole du Futuroscope, où l’université, l’ISAE-ENSMA et le CNRS ont lancé un campus aéronautique et transport, avec la plateforme technologique Prometée. L’ISAE-ENSMA est l’École nationale supérieure de mécanique et d’aérotechnique. Nous n’avons pas de lien avec ces établissements.",
    zone: "Dans la Communauté urbaine du Grand Poitiers (40 communes, 197 408 habitants), Poitiers côtoie Buxerolles, Migné-Auxances, Biard, Ligugé ou Chasseneuil-du-Poitou : le bassin d’emploi dépasse la seule commune. Selon Grand Poitiers, le parc Aliénor d’Aquitaine, près de l’axe autoroutier et de la ligne à grande vitesse, réunit production industrielle, distribution, logistique et énergies renouvelables, et la zone de Chaumont occupe le sud de la ville. La Journée IA se tient dans vos locaux : audit le matin, formation l’après-midi (15 participants au maximum), après un entretien gratuit d’environ 45 minutes, préalable à toute réservation.",
  },
  faqLocale: [
    {
      q: "Le commerce est-il le premier employeur à Poitiers ?",
      a: "Il est premier par le nombre d’établissements privés (617), mais pas par l’emploi. Au 31 décembre 2025, l’Urssaf recense 6 052 salariés dans l’administration, l’enseignement, la santé et l’action sociale (secteur privé), contre 5 876 dans le commerce. Pour une boutique comme pour un établissement de santé, la Journée IA commence par vos tâches répétitives, non par un modèle de secteur.",
    },
    {
      q: "Une entreprise de Buxerolles ou de Chasseneuil-du-Poitou peut-elle réserver ?",
      a: "Oui : Buxerolles et Chasseneuil-du-Poitou comptent parmi les 40 communes du Grand Poitiers, comme la ville centre, et la réservation leur est ouverte au même titre. Quinze personnes au plus suivent la formation. Le lieu et la date se décident lors du Diagnostic IA gratuit de 45 minutes.",
    },
    {
      q: "Travaillez-vous avec le campus du Futuroscope ?",
      a: "Non, aucun partenariat ne nous lie à l’Université de Poitiers, à l’ISAE-ENSMA ni à la Technopole du Futuroscope. Même pour une entreprise voisine du campus aéronautique et transport, le principe reste le même : un audit de vos usages, puis une formation pratique construite à partir de vos propres documents et de vos outils actuels.",
    },
  ],
  identite: {
    consulteLe: "2026-12-03",
    paragraphes: [
      {
        texte:
          "À Poitiers, on construit pour durer. Le baptistère Saint-Jean, rue Jean-Jaurès, compte parmi les plus anciens édifices chrétiens de France ; il conserve des peintures murales médiévales et une collection de sarcophages mérovingiens. Notre-Dame-la-Grande, église romane à la façade sculptée du XIIᵉ siècle, figure parmi les « monuments exceptionnels » selon la ville. Dans le quartier des Dunes, l’hypogée mérovingien ne s’ouvre que lors de visites guidées, sur réservation.",
        sources: [
          "https://www.grandpoitiers.fr/information-transversale/annuaire-des-equipements/baptistere-saint-jean-1-49704",
          "https://pop.culture.gouv.fr/notice/merimee/PA00105585",
          "https://www.poitiers.fr/des-monuments-exceptionnels",
          "https://www.grandpoitiers.fr/information-transversale/agenda/visite-de-lhypogee-des-dunes-60846/pdf",
        ],
      },
      {
        texte:
          "Le Palais des ducs d’Aquitaine, résidence des comtes de Poitou et ducs d’Aquitaine que la ville associe à Aliénor d’Aquitaine, a longtemps abrité le palais de justice ; sa grande salle et la tour Maubergeon en sont les pièces maîtresses. Le marché Notre-Dame, couvert du mardi au samedi et en plein air le samedi, est un rendez-vous où l’on se croise d’un étal à l’autre.",
        sources: [
          "https://www.poitiers.fr/sites/default/files/2022-05/FOCUS_PALAIS_DES_DUCS_D'AQUITAINE_POITIERS.pdf",
          "https://www.lepalais.poitiers.fr/le-palais-english-version",
          "https://www.grandpoitiers.fr/information-transversale/annuaire-des-equipements/marche-notre-dame-50965",
        ],
      },
    ],
  },
};
