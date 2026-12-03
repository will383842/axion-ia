// Fiche locale Toulouse : chiffres Urssaf (open.urssaf.fr) et geo.api.gouv.fr relevés le 2026-11-18 ; institutions et textes revus le 2026-12-02.
// Aucun chiffre sans source (voir les champs url*) ; la prose ne reprend que ces champs.
import type { FicheLocale } from "./types";

export const FICHE_TOULOUSE: FicheLocale = {
  slug: "toulouse",
  nomVille: "Toulouse",
  dateFiche: "2026-12-02",
  population: {
    valeur: 514819,
    source: "INSEE, population municipale, via geo.api.gouv.fr",
    url: "https://geo.api.gouv.fr/communes/31555?fields=nom,population,epci",
    consulteLe: "2026-11-18",
  },
  epci: {
    nom: "Toulouse Métropole",
    code: "243100518",
    population: 832348,
    nombreCommunes: 37,
    source: "geo.api.gouv.fr (intercommunalités)",
    url: "https://geo.api.gouv.fr/epcis/243100518/communes?fields=nom,code,population",
    urlPopulation: "https://geo.api.gouv.fr/epcis/243100518?fields=nom,population",
    communes: [
      "Aigrefeuille",
      "Aucamville",
      "Aussonne",
      "Balma",
      "Beaupuy",
      "Beauzelle",
      "Blagnac",
      "Brax",
      "Bruguières",
      "Castelginest",
      "Colomiers",
      "Cornebarrieu",
      "Cugnaux",
      "Drémil-Lafage",
      "Fenouillet",
      "Flourens",
      "Fonbeauzard",
      "Gagnac-sur-Garonne",
      "Gratentour",
      "L'Union",
      "Launaguet",
      "Lespinasse",
      "Mondonville",
      "Mondouzil",
      "Mons",
      "Montrabé",
      "Pibrac",
      "Pin-Balma",
      "Quint-Fonsegrives",
      "Saint-Alban",
      "Saint-Jean",
      "Saint-Jory",
      "Saint-Orens-de-Gameville",
      "Seilh",
      "Toulouse",
      "Tournefeuille",
      "Villeneuve-Tolosane",
    ],
    consulteLe: "2026-11-18",
  },
  entreprises: {
    millesime: 2025,
    perimetre: "commune",
    etablissements: 16880,
    salaries: 247636,
    urlTotal:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&where=code_commune%20in%20(%2231555%22)",
    urlSecteurs:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=secteur_na17%2C%20sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&group_by=secteur_na17&order_by=e%20desc&where=code_commune%20in%20(%2231555%22)&limit=20",
    source:
      "Urssaf, établissements employeurs et effectifs salariés du secteur privé, par commune et APE (au 31/12/2025)",
    consulteLe: "2026-11-18",
    secteurs: [
      {
        code: "MN",
        libelle: "Activités scientifiques, techniques et services administratifs",
        etablissements: 3913,
        salaries: 57104,
      },
      {
        code: "GZ",
        libelle: "Commerce",
        etablissements: 3011,
        salaries: 24385,
      },
      {
        code: "RU",
        libelle: "Autres activités de services",
        etablissements: 1918,
        salaries: 12787,
      },
      {
        code: "IZ",
        libelle: "Hébergement et restauration",
        etablissements: 1851,
        salaries: 14533,
      },
    ],
    infoCom: {
      etablissements: 922,
      salaries: 18944,
    },
    extras: {
      transports: {
        etablissements: 28,
        salaries: 30964,
      },
      agroalimentaire: {
        etablissements: 221,
        salaries: 1790,
      },
    },
  },
  institutions: [
    {
      nom: "Université de Toulouse",
      categorie: "universite",
      url: "https://www.univ-toulouse.fr/",
      role: "communauté d’universités et d’établissements de Toulouse",
      consulteLe: "2026-12-02",
    },
    {
      nom: "Aerospace Valley",
      categorie: "pole",
      url: "https://www.aerospace-valley.com/",
      role: "pôle de compétitivité de l’aéronautique, de l’espace et des drones, en Occitanie et en Nouvelle-Aquitaine",
      consulteLe: "2026-12-02",
    },
    {
      nom: "Aéroport Toulouse-Blagnac",
      categorie: "aeroport",
      url: "https://www.toulouse.aeroport.fr/",
      role: "aéroport de la métropole",
      consulteLe: "2026-12-02",
    },
  ],
  prose: {
    tissu:
      "Toulouse pèse 16 880 établissements employeurs privés et 247 636 salariés au 31 décembre 2025 (Urssaf). Un chiffre détonne : 28 établissements de fabrication de matériels de transport rassemblent 30 964 salariés, soit peu d’établissements pour de très gros effectifs, à l’opposé du reste du tissu. Les activités scientifiques et techniques réunissent 57 104 salariés dans 3 913 établissements ; le commerce compte 3 011 établissements, l’hébergement-restauration 14 533 salariés, les autres services 12 787. L’information et la communication comptent 922 établissements et 18 944 salariés ; l’agroalimentaire, 221 établissements.",
    ecosysteme:
      "Aerospace Valley, dont le site met en avant les filières aéronautique, espace et drones en Occitanie et en Nouvelle-Aquitaine, est un pôle de compétitivité. L’Université de Toulouse réunit les universités et établissements de la ville, ce qui aide à situer l’offre de formation locale. Le site de l’aéroport Toulouse-Blagnac invite à découvrir les destinations, suivre les vols et réserver son parking. Aucune société privée n’est nommée ici : un nom d’entreprise placé près de notre offre ressemblerait à une référence client que nous n’avons pas.",
    zone: "Toulouse Métropole regroupe 37 communes et 832 348 habitants, de Blagnac à Tournefeuille en passant par Colomiers, Balma, Cugnaux, Saint-Orens-de-Gameville, Quint-Fonsegrives et L'Union. Pas de bureau toulousain : la journée se tient dans vos locaux. Le Diagnostic IA offert, 45 minutes, fixe l’adresse comme la date. L’audit du matin dure de 2 à 4 h selon l’entreprise, la formation de l’après-midi 4 h, pour 15 personnes au plus.",
  },
  faqLocale: [
    {
      q: "Que disent les chiffres de l’aéronautique à Toulouse ?",
      a: "L’Urssaf recense dans la commune 28 établissements de fabrication de matériels de transport, qui emploient 30 964 salariés. L’écart entre ces deux nombres montre des sites très grands, au milieu de 16 880 établissements employeurs en tout. Le reste du tissu, fait d’établissements bien plus modestes, est celui auquel s’adresse la journée, bâtie sur vos dossiers plutôt que sur ceux de la filière aérienne.",
    },
    {
      q: "Venez-vous à Colomiers, Blagnac ou Saint-Jory ?",
      a: "Oui, dans les 37 communes de Toulouse Métropole, dont Colomiers, Blagnac, Balma, Cugnaux et Saint-Jory. Nous n’avons pas de bureau à Toulouse : audit et formation se déroulent chez vous, dans la salle que vous choisissez, quel que soit le quartier ou la zone d’activités. Le Diagnostic IA offert de 45 minutes sert à convenir de la date, de l’adresse et du nombre de participants, sans réservation préalable.",
    },
    {
      q: "Quel poids pour le travail de bureau à Toulouse ?",
      a: "Les activités scientifiques, techniques et administratives rassemblent 3 913 établissements et 57 104 salariés, plus que toute autre branche chiffrée, devant le commerce (3 011 établissements, 24 385 salariés). Les autres services comptent 1 918 établissements, l’hébergement-restauration 1 851. Ce sont des métiers de dossiers, de courriels et de devis, où un assistant IA a une prise concrète : rédiger, résumer, trier, comparer.",
    },
  ],
  identite: {
    consulteLe: "2026-12-03",
    paragraphes: [
      {
        texte:
          "Le Capitole, bâtiment du XVIIIᵉ siècle, abrite l’hôtel de ville et le Théâtre du Capitole. La basilique Saint-Sernin, bâtie pour l’essentiel entre 1080 et 1120, est inscrite à l’UNESCO au titre des chemins de Compostelle. Le canal du Midi, classé lui aussi, relie Toulouse à la Méditerranée : un décor que les dirigeants de la ville longent chaque jour pour rejoindre un rendez-vous ou un atelier.",
        sources: [
          "https://www.toulouse-tourisme.com/en/unmissables/",
          "https://www.toulouse-tourisme.com/?p=5907",
          "https://us.france.fr/en/occitanie-south-of-france/article/visit-toulouse-0",
        ],
      },
      {
        texte:
          "Le marché couvert Victor Hugo, que l’office de tourisme présente comme le plus grand de la ville, réserve les produits du terroir au rez-de-chaussée et des restaurants à l’étage. Côté table, le cassoulet tient son nom de la cassole en terre cuite, et la saucisse de Toulouse en est la vedette. En février, la Fête de la violette occupe la place du Capitole, avec rempotage, expositions et marché de producteurs et d’artisans, entrée libre.",
        sources: [
          "https://www.toulouse-tourisme.com/commerce/marche-couvert-victor-hugo/",
          "https://metropole.toulouse.fr/annuaire/marche-couvert-victor-hugo",
          "https://www.toulouse-tourisme.com/manger-boire-un-verre/les-specialites-culinaires-de-toulouse/",
          "https://www.toulouse-tourisme.com/en/agenda/fete-de-la-violette",
        ],
      },
      {
        texte:
          "L’aéronautique et l’espace ont leur pôle : Aerospace Valley, créé en 2005, couvre l’Occitanie et la Nouvelle-Aquitaine. Le site Airbus Jean-Luc Lagardère, contigu à l’aéroport de Toulouse-Blagnac et ouvert en 2004 pour l’A380, a vu inaugurer le 15 juin 2026 une seconde ligne d’assemblage final A320, après la première de juillet 2023. À Blagnac, commune voisine, le musée Aeroscopia conserve le premier prototype d’A320 et l’A380 MSN002.",
        sources: [
          "https://www.entreprises.gouv.fr/fr/innovation/poles-de-competitivite/aerospace-valley",
          "https://www.airbus.com/en/newsroom/press-releases/2004-05-airbus-a380-assembly-site-is-opened-by-french-prime-minister",
          "https://www.airbus.com/fr/newsroom/press-releases/2026-06-airbus-inaugure-une-deuxieme-ligne-dassemblage-final-de-la-famille-a320-a-toulouse",
          "https://www.aeroscopia.fr/en/infospratiques",
        ],
      },
    ],
  },
};
