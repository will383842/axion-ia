// Fiche locale Mulhouse : chiffres Urssaf (open.urssaf.fr) et geo.api.gouv.fr relevés le 2026-12-02.
// Aucun chiffre sans source (voir les champs url*) ; la prose ne reprend que ces champs.
import type { FicheLocale } from "./types";

export const FICHE_MULHOUSE: FicheLocale = {
  slug: "mulhouse",
  nomVille: "Mulhouse",
  dateFiche: "2026-12-02",
  population: {
    valeur: 104978,
    source: "INSEE, population municipale, via geo.api.gouv.fr",
    url: "https://geo.api.gouv.fr/communes/68224?fields=nom,population,epci",
    consulteLe: "2026-12-02",
  },
  epci: {
    nom: "Mulhouse Alsace Agglomération",
    code: "200066009",
    population: 274260,
    nombreCommunes: 39,
    source: "geo.api.gouv.fr (intercommunalités)",
    url: "https://geo.api.gouv.fr/epcis/200066009/communes?fields=nom,code,population",
    urlPopulation: "https://geo.api.gouv.fr/epcis/200066009?fields=nom,population",
    communes: [
      "Baldersheim",
      "Bantzenheim",
      "Battenheim",
      "Berrwiller",
      "Bollwiller",
      "Bruebach",
      "Brunstatt-Didenheim",
      "Chalampé",
      "Dietwiller",
      "Eschentzwiller",
      "Feldkirch",
      "Flaxlanden",
      "Galfingue",
      "Habsheim",
      "Heimsbrunn",
      "Hombourg",
      "Illzach",
      "Kingersheim",
      "Lutterbach",
      "Morschwiller-le-Bas",
      "Mulhouse",
      "Niffer",
      "Ottmarsheim",
      "Petit-Landau",
      "Pfastatt",
      "Pulversheim",
      "Reiningue",
      "Richwiller",
      "Riedisheim",
      "Rixheim",
      "Ruelisheim",
      "Sausheim",
      "Staffelfelden",
      "Steinbrunn-le-Bas",
      "Ungersheim",
      "Wittelsheim",
      "Wittenheim",
      "Zillisheim",
      "Zimmersheim",
    ],
    consulteLe: "2026-12-02",
  },
  entreprises: {
    millesime: 2025,
    perimetre: "commune",
    etablissements: 3203,
    salaries: 35676,
    urlTotal:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&where=code_commune%20in%20(%2268224%22)",
    urlSecteurs:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=secteur_na17%2C%20sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&group_by=secteur_na17&order_by=e%20desc&where=code_commune%20in%20(%2268224%22)&limit=20",
    source:
      "Urssaf, établissements employeurs et effectifs salariés du secteur privé, par commune et APE (au 31/12/2025)",
    consulteLe: "2026-12-02",
    secteurs: [
      {
        code: "MN",
        libelle: "Activités scientifiques, techniques et services administratifs",
        etablissements: 667,
        salaries: 6748,
      },
      {
        code: "GZ",
        libelle: "Commerce",
        etablissements: 639,
        salaries: 4375,
      },
      {
        code: "OQ",
        libelle: "Administration, enseignement, santé et action sociale (part privée)",
        etablissements: 443,
        salaries: 9661,
      },
      {
        code: "IZ",
        libelle: "Hébergement et restauration",
        etablissements: 359,
        salaries: 2557,
      },
      {
        code: "C5",
        libelle: "Autres produits industriels",
        etablissements: 40,
        salaries: 1057,
      },
      {
        code: "C3",
        libelle: "Équipements électriques, électroniques, informatiques",
        etablissements: 10,
        salaries: 436,
      },
      {
        code: "HZ",
        libelle: "Transports",
        etablissements: 61,
        salaries: 2563,
      },
    ],
    infoCom: {
      etablissements: 94,
      salaries: 771,
    },
    extras: {
      transports: {
        etablissements: 61,
        salaries: 2563,
      },
      agroalimentaire: {
        etablissements: 50,
        salaries: 400,
      },
    },
  },
  institutions: [
    {
      nom: "Université de Haute-Alsace",
      categorie: "universite",
      url: "https://www.uha.fr/",
      role: "université de Mulhouse et de la Haute-Alsace",
      consulteLe: "2026-12-02",
    },
    {
      nom: "ENSISA",
      categorie: "ecole",
      url: "https://www.ensisa.uha.fr/",
      role: "école nationale supérieure d’ingénieurs Sud-Alsace, au sein de l’université",
      consulteLe: "2026-12-02",
    },
    {
      nom: "EuroAirport",
      categorie: "aeroport",
      url: "https://www.euroairport.com/",
      role: "aéroport binational",
      consulteLe: "2026-12-02",
    },
    {
      nom: "Pôle Véhicule du Futur",
      categorie: "pole",
      url: "https://www.vehiculedufutur.com/",
      role: "pôle de compétitivité de la filière automobile, des transports terrestres et des mobilités",
      consulteLe: "2026-12-02",
    },
  ],
  prose: {
    tissu:
      "L’Urssaf arrête au 31 décembre 2025 le portrait suivant pour Mulhouse : 3 203 établissements employeurs et 35 676 salariés du privé. Les services scientifiques, techniques et administratifs alignent le plus grand nombre de sites (667), mais c’est le bloc administration, enseignement et santé, côté privé, qui emploie le plus : 9 661 salariés répartis dans 443 établissements. L’industrie garde une vraie place : 1 057 salariés répartis sur 40 établissements de produits industriels divers, et 436 dans seulement 10 établissements d’équipements électriques, électroniques et informatiques. Le profil mêle donc bureaux, santé et ateliers, et ce mélange explique pourquoi nous ne partons jamais d’un modèle de ville : chaque structure garde ses propres habitudes de travail.",
    ecosysteme:
      "Trois mots résument les repères publics lus ici : formation, filière, frontière. Formation avec l’Université de Haute-Alsace et l’ENSISA, école d’ingénieurs Sud-Alsace. Filière avec le Pôle Véhicule du Futur, qui anime l’automobile, les transports terrestres et les mobilités en Bourgogne-Franche-Comté et Grand Est. Frontière avec l’EuroAirport, présenté sur son site comme le seul aéroport binational au monde. Ces quatre noms viennent de pages officielles ; ils n’indiquent ni accord ni relation commerciale avec nous, et aucune entreprise privée n’est citée.",
    zone: "Mulhouse Alsace Agglomération compte 39 communes et 274 260 habitants, dont 104 978 résident à Mulhouse. Illzach, Kingersheim, Rixheim et Wittenheim sont dans le même ensemble. Pas de local mulhousien : le travail se tient dans votre entreprise, avec un audit de 2 à 4 h le matin puis, l’après-midi, une formation de 4 h limitée à 15 personnes. Pour caler le lieu et la date, on commence par le Diagnostic IA gratuit, 45 minutes d’échange.",
  },
  faqLocale: [
    {
      q: "Quel secteur emploie le plus de salariés du privé à Mulhouse ?",
      a: "Selon l’Urssaf (31 décembre 2025), c’est le bloc administration, enseignement et santé, côté privé, avec 9 661 salariés ; viennent ensuite les services scientifiques et administratifs (6 748) puis le commerce (4 375). Le nombre d’établissements classe autrement : services scientifiques (667) devant le commerce (639). Ces ordres de grandeur situent la ville ; la Journée IA, elle, part de vos propres tâches.",
    },
    {
      q: "Une entreprise de Rixheim ou d’Illzach doit-elle venir à Mulhouse ?",
      a: "Non : les 39 communes de l’agglomération sont couvertes et le travail se tient dans vos locaux, qu’ils soient à Rixheim, à Illzach ou à Mulhouse même. Nous n’avons pas de bureau en Alsace, ce qui évite à vos équipes de se mobiliser ailleurs. L’adresse, le jour et la liste des participants s’arrêtent pendant le Diagnostic IA gratuit, avant toute réservation de la journée complète. Nous précisons aussi qui, dans l’équipe, participera à la formation du jour.",
    },
    {
      q: "L’industrie mulhousienne change-t-elle la manière de travailler ?",
      a: "Les équipements électriques et informatiques emploient 436 salariés dans 10 établissements, et les transports 2 563 dans 61 (Urssaf, 31 décembre 2025). Peu de sites, mais de grosses équipes, où circulent fiches, plannings et documents techniques. Nous commençons toujours par vos tâches concrètes, avant de proposer des cas d’usage classés par priorité.",
    },
  ],
  identite: {
    consulteLe: "2026-12-03",
    paragraphes: [
      {
        texte:
          "L’hôtel de ville, édifié au XVIᵉ siècle, est le symbole de l’ancienne République de Mulhouse. Le passé industriel se lit aussi dans la cité ouvrière : entre 1853 et 1897, ses 1 243 maisons à jardinet ont été proposées en accession à la propriété. Dans une ancienne filature construite en 1880, le Musée national de l’Automobile – Collection Schlumpf a ouvert au public le 10 juillet 1982, et la Cité du Train est considérée comme le plus grand musée ferroviaire d’Europe.",
        sources: [
          "https://www.mulhouse.fr/musee-historique-de-mulhouse",
          "https://mulhouse.fr/wp-content/uploads/2025/03/Batiments-prestigieux.pdf",
          "https://www.mulhouse.fr/decouvrir-mulhouse/histoire-patrimoine/",
          "https://www.m2a.fr/wp-content/uploads/2019/06/circuits-a-velo-cites-ouvrieres.pdf",
          "https://pop.culture.gouv.fr/notice/museo/M0035",
          "https://pop.culture.gouv.fr/notice/museo/M0036",
        ],
      },
      {
        texte:
          "Chaque hiver, le marché de Noël s’installe place de la Réunion, autour du temple Saint-Étienne, et une étoffe de Noël nouvelle l’habille depuis vingt-huit ans. À l’occasion des 800 ans de la ville, la recette de la gaufre à la mulhousienne, vedette des pâtissiers pendant plusieurs siècles, a été retrouvée dans les archives, et le musée historique conserve de nombreux moules à gaufres.",
        sources: [
          "https://www.tourisme-mulhouse.com/en/experiences/mulhouse-christmas-market/",
          "https://www.tourisme-mulhouse.com/en/experiences/christmas-fabrics-in-mulhouse/",
          "https://www.mulhouse.fr/wp-content/uploads/2025/08/Ville-de-Mulhouse-CP-Un-concours-pour-celebrer-la-gaufre-a-la-mulhousienne.pdf",
          "https://www.tourisme-mulhouse.com/en/inspiration/gourmet-stroll/",
        ],
      },
      {
        texte:
          "Sur les hauteurs du Rebberg, le parc zoologique et botanique, fondé en 1868, fut d’abord un lieu de détente pour les ouvriers des fabriques ; Mulhouse Alsace Agglomération le gère aujourd’hui. À Ungersheim, commune voisine, l’Écomusée d’Alsace a ouvert le 1ᵉʳ juin 1984 sur un ancien site des Mines de potasse d’Alsace, où des bénévoles avaient remonté en 1980 une première maison, celle de Kœtzingue.",
        sources: [
          "https://www.m2a.fr/wp-content/uploads/2023/03/DP-m2A-Parc-zoologique-et-botanique-Lancement-de-la-saison-2023_22.03.pdf",
          "https://www.m2a.fr/wp-content/uploads/2025/08/DP-m2A-Parc-Zoologique-Botanique-de-Mulhouse-Horizon-Afrique-nouvel-espace-de-conservation-des-especes.pdf",
          "https://www.ecomusee.alsace/en/agenda-en/the-association/",
          "https://www.ecomusee.alsace/en/koetzingue-house/",
          "https://pop.culture.gouv.fr/notice/museo/M0048",
        ],
      },
    ],
  },
};
