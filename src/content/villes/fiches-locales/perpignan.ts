// Fiche locale Perpignan : chiffres Urssaf (open.urssaf.fr) et geo.api.gouv.fr relevés le 2026-12-02.
// Aucun chiffre sans source (voir les champs url*) ; la prose ne reprend que ces champs.
import type { FicheLocale } from "./types";

export const FICHE_PERPIGNAN: FicheLocale = {
  slug: "perpignan",
  nomVille: "Perpignan",
  dateFiche: "2026-12-02",
  population: {
    valeur: 121616,
    source: "INSEE, population municipale, via geo.api.gouv.fr",
    url: "https://geo.api.gouv.fr/communes/66136?fields=nom,population,epci",
    consulteLe: "2026-12-02",
  },
  epci: {
    nom: "Perpignan Méditerranée Métropole",
    code: "200027183",
    population: 279615,
    nombreCommunes: 37,
    source: "geo.api.gouv.fr (intercommunalités)",
    url: "https://geo.api.gouv.fr/epcis/200027183/communes?fields=nom,code,population",
    urlPopulation: "https://geo.api.gouv.fr/epcis/200027183?fields=nom,population",
    communes: [
      "Baho",
      "Baixas",
      "Bompas",
      "Cabestany",
      "Calce",
      "Canet-en-Roussillon",
      "Canohès",
      "Cases-de-Pène",
      "Cassagnes",
      "Corneilla-la-Rivière",
      "Espira-de-l'Agly",
      "Estagel",
      "Le Barcarès",
      "Le Soler",
      "Llupia",
      "Montner",
      "Opoul-Périllos",
      "Perpignan",
      "Peyrestortes",
      "Pollestres",
      "Ponteilla",
      "Pézilla-la-Rivière",
      "Rivesaltes",
      "Saint-Estève",
      "Saint-Féliu-d'Avall",
      "Saint-Hippolyte",
      "Saint-Laurent-de-la-Salanque",
      "Saint-Nazaire",
      "Sainte-Marie-la-Mer",
      "Saleilles",
      "Tautavel",
      "Torreilles",
      "Toulouges",
      "Villelongue-de-la-Salanque",
      "Villeneuve-de-la-Raho",
      "Villeneuve-la-Rivière",
      "Vingrau",
    ],
    consulteLe: "2026-12-02",
  },
  entreprises: {
    millesime: 2025,
    perimetre: "commune",
    etablissements: 4776,
    salaries: 47258,
    urlTotal:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&where=code_commune%20in%20(%2266136%22)",
    urlSecteurs:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=secteur_na17%2C%20sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&group_by=secteur_na17&order_by=e%20desc&where=code_commune%20in%20(%2266136%22)&limit=20",
    source:
      "Urssaf, établissements employeurs et effectifs salariés du secteur privé, par commune et APE (au 31/12/2025)",
    consulteLe: "2026-12-02",
    secteurs: [
      {
        code: "GZ",
        libelle: "Commerce",
        etablissements: 1287,
        salaries: 11536,
      },
      {
        code: "MN",
        libelle: "Activités scientifiques, techniques et services administratifs",
        etablissements: 894,
        salaries: 8554,
      },
      {
        code: "OQ",
        libelle: "Administration, enseignement, santé et action sociale (part privée)",
        etablissements: 469,
        salaries: 7649,
      },
      {
        code: "IZ",
        libelle: "Hébergement et restauration",
        etablissements: 446,
        salaries: 3093,
      },
      {
        code: "RU",
        libelle: "Autres activités de services",
        etablissements: 432,
        salaries: 1914,
      },
      {
        code: "HZ",
        libelle: "Transports",
        etablissements: 170,
        salaries: 4472,
      },
    ],
    infoCom: {
      etablissements: 96,
      salaries: 944,
    },
    extras: {
      transports: {
        etablissements: 170,
        salaries: 4472,
      },
      agroalimentaire: {
        etablissements: 65,
        salaries: 1420,
      },
    },
  },
  institutions: [
    {
      nom: "Université Perpignan Via Domitia",
      categorie: "universite",
      url: "https://www.univ-perp.fr/",
      role: "université de Perpignan",
      consulteLe: "2026-12-02",
    },
    {
      nom: "IUT de Perpignan",
      categorie: "ecole",
      url: "https://iut.univ-perp.fr/",
      role: "institut universitaire de technologie",
      consulteLe: "2026-12-02",
    },
    {
      nom: "Aéroport de Perpignan Rivesaltes Méditerranée",
      categorie: "aeroport",
      url: "https://www.aeroport-perpignan.com/",
      role: "aéroport qui publie destinations et vols du jour",
      consulteLe: "2026-12-02",
    },
    {
      nom: "La French Tech Perpignan",
      categorie: "french-tech",
      url: "https://frenchtech-perpignan.fr/",
      role: "réseau qui connecte entrepreneurs, investisseurs et acteurs publics",
      consulteLe: "2026-12-02",
    },
  ],
  prose: {
    tissu:
      "Prenons le registre des employeurs du privé tel que l’Urssaf l’arrête au 31 décembre 2025 : 4 776 établissements et 47 258 postes salariés pour Perpignan. Le commerce domine sans partage, avec 1 287 établissements et 11 536 salariés, très au-dessus des services scientifiques, techniques et administratifs (894). La surprise vient du bloc administration, enseignement et santé, côté privé : 469 établissements seulement, mais 7 649 salariés, soit plus que les 3 093 de l’hébergement-restauration. Même constat dans les transports : 170 établissements pour 4 472 salariés, donc des équipes bien plus fournies que la moyenne locale.",
    ecosysteme:
      "Pour situer Perpignan côté savoir et réseau, quatre adresses ont été lues sur leurs sites : l’Université Perpignan Via Domitia ; son IUT, institut universitaire de technologie ; l’aéroport de Perpignan Rivesaltes Méditerranée, dont la page d’accueil détaille destinations et vols du jour ; et La French Tech Perpignan, qui s’annonce comme un réseau reliant entrepreneurs, investisseurs et acteurs publics. Citer ces noms ne crée aucun lien entre eux et nous. Aucune société privée n’est mentionnée, pour que cette fiche reste un simple repère de territoire.",
    zone: "Perpignan Méditerranée Métropole assemble 37 communes pour 279 615 habitants ; Perpignan en abrite 121 616. Canet-en-Roussillon, Rivesaltes, Cabestany et Saint-Estève sont voisines au sein de ce périmètre. Nous n’avons pas de bureau perpignanais : l’équipe se rend chez le client. La matinée accueille l’audit, de 2 à 4 h selon la structuration de l’entreprise ; l’après-midi, une formation de 4 h réunit 15 personnes au plus. Lieu et jour sont décidés pendant le Diagnostic IA gratuit, un premier échange de 45 minutes.",
  },
  faqLocale: [
    {
      q: "Le commerce est-il le premier employeur privé de Perpignan ?",
      a: "Pour le nombre d’établissements comme pour les emplois, oui : 1 287 établissements et 11 536 salariés, selon l’Urssaf au 31 décembre 2025, soit nettement plus que les services scientifiques et administratifs (8 554 salariés). Un tel chiffre décrit la ville, pas votre entreprise. Si vous tenez une boutique ou un négoce, la Journée IA ira chercher vos tâches répétitives : relances, devis, commandes, courriers fournisseurs.",
    },
    {
      q: "Faut-il être à Perpignan même pour réserver ?",
      a: "Non. Les 37 communes de la métropole sont concernées, de Baho à Vingrau. Comme nous n’avons pas de local sur place, tout se passe chez vous : audit puis formation, avec 15 personnes au maximum côté formation. La réservation passe d’abord par le Diagnostic IA gratuit, qui sert justement à arrêter l’adresse, la date et les participants.",
    },
    {
      q: "Que changent les transports et l’agroalimentaire locaux ?",
      a: "Rien à la méthode, tout au contenu. L’Urssaf compte 170 établissements de transports pour 4 472 salariés, et 65 établissements agroalimentaires pour 1 420 salariés. Ce sont des équipes qui jonglent avec plannings, lots, bons de livraison ou fiches de traçabilité. Nous partons de ces tâches concrètes, puis nous classons des cas d’usage réalistes à votre échelle.",
    },
  ],
  identite: {
    consulteLe: "2026-12-03",
    paragraphes: [
      {
        texte:
          "En 1276, Jacques II de Majorque fit de Perpignan sa capitale continentale, et le palais qu’il y bâtit sur la colline du Puig del Rei porte encore le nom des rois de Majorque. Plus bas, le Castillet, ancienne porte de l’enceinte, abrite le musée Casa Pairal, consacré aux arts et traditions populaires catalans. Chaque Vendredi saint, les pénitents de la Sanch partent de l’église Saint-Jacques pour traverser le centre historique ; ces processions figurent à l’inventaire national du patrimoine culturel immatériel.",
        sources: [
          "https://www.tourisme-pyreneesorientales.com/en/destination/not-to-be-missed/palace-of-the-kings-of-majorca/",
          "https://www.tourisme-pyreneesorientales.com/en/destination/le-musee-casa-pairal-castillet-perpignan-en-5743244/",
          "https://www.tourisme-occitanie.com/fr/fiche/patrimoine-culturel/le-musee-casa-pairal-castillet-perpignan_TFOPCULAR066FS0004T/",
          "https://www.culture.gouv.fr/Media/La-Sanch-processions-des-penitents-du-Vendredi-saint-en-Roussillon-Pyrenees-Orientales",
          "https://www.tourisme-pyreneesorientales.com/en/blog/procession-of-the-sanch/",
        ],
      },
      {
        texte:
          "À la fin de l’été, Visa pour l’image, né en 1989, installe le photojournalisme dans les lieux de la ville pendant une quinzaine de jours. La plateforme Saint-Charles International réunit commercialisation, transport et logistique des fruits et légumes, et un « train des primeurs » la relie à Rungis. Le terroir se lit aussi dans les appellations : l’AOP Muscat de Rivesaltes, reconnue en 1956, s’étend sur 89 communes des Pyrénées-Orientales et 9 de l’Aude, et les Abricots rouges du Roussillon bénéficient de l’AOP depuis 2016.",
        sources: [
          "https://www.tourisme-pyreneesorientales.com/en/agenda-en/major-events/visa-pour-limage-festival/",
          "https://www.tourisme-occitanie.com/agenda/temps-forts/visa-pour-l-image/",
          "https://www-rec.franceagrimer.fr/content/download/34332/312430/file/2014+10+CP+FranceAgriMer-Saint+Charles+International.pdf",
          "https://www.info.gouv.fr/jean-castex-relance-le-train-des-primeurs",
          "https://www.inao.gouv.fr/produit/muscat-de-rivesaltes-7767",
          "https://eur-lex.europa.eu/eli/reg_impl/2016/198/oj/eng/pdf",
          "https://www.inao.gouv.fr/node/1593/printable/pdf",
        ],
      },
    ],
  },
};
