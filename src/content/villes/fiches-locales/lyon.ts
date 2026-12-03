// Fiche locale Lyon : chiffres Urssaf (open.urssaf.fr) et geo.api.gouv.fr relevés le 2026-11-18 ; institutions et textes revus le 2026-12-02.
// Aucun chiffre sans source (voir les champs url*) ; la prose ne reprend que ces champs.
import type { FicheLocale } from "./types";

export const FICHE_LYON: FicheLocale = {
  slug: "lyon",
  nomVille: "Lyon",
  dateFiche: "2026-12-02",
  population: {
    valeur: 519127,
    source: "INSEE, population municipale, via geo.api.gouv.fr",
    url: "https://geo.api.gouv.fr/communes/69123?fields=nom,population,epci",
    consulteLe: "2026-11-18",
  },
  epci: {
    nom: "Métropole de Lyon",
    code: "200046977",
    population: 1433613,
    nombreCommunes: 58,
    source: "geo.api.gouv.fr (intercommunalités)",
    url: "https://geo.api.gouv.fr/epcis/200046977/communes?fields=nom,code,population",
    urlPopulation: "https://geo.api.gouv.fr/epcis/200046977?fields=nom,population",
    communes: [
      "Albigny-sur-Saône",
      "Bron",
      "Cailloux-sur-Fontaines",
      "Caluire-et-Cuire",
      "Champagne-au-Mont-d'Or",
      "Charbonnières-les-Bains",
      "Charly",
      "Chassieu",
      "Collonges-au-Mont-d'Or",
      "Corbas",
      "Couzon-au-Mont-d'Or",
      "Craponne",
      "Curis-au-Mont-d'Or",
      "Dardilly",
      "Décines-Charpieu",
      "Écully",
      "Feyzin",
      "Fleurieu-sur-Saône",
      "Fontaines-Saint-Martin",
      "Fontaines-sur-Saône",
      "Francheville",
      "Genay",
      "Givors",
      "Grigny-sur-Rhône",
      "Irigny",
      "Jonage",
      "La Mulatière",
      "La Tour-de-Salvagny",
      "Limonest",
      "Lissieu",
      "Lyon",
      "Marcy-l'Étoile",
      "Meyzieu",
      "Mions",
      "Montanay",
      "Neuville-sur-Saône",
      "Oullins-Pierre-Bénite",
      "Poleymieux-au-Mont-d'Or",
      "Quincieux",
      "Rillieux-la-Pape",
      "Rochetaillée-sur-Saône",
      "Saint-Cyr-au-Mont-d'Or",
      "Saint-Didier-au-Mont-d'Or",
      "Saint-Fons",
      "Saint-Genis-Laval",
      "Saint-Genis-les-Ollières",
      "Saint-Germain-au-Mont-d'Or",
      "Saint-Priest",
      "Saint-Romain-au-Mont-d'Or",
      "Sainte-Foy-lès-Lyon",
      "Sathonay-Camp",
      "Sathonay-Village",
      "Solaize",
      "Tassin-la-Demi-Lune",
      "Vaulx-en-Velin",
      "Vénissieux",
      "Vernaison",
      "Villeurbanne",
    ],
    consulteLe: "2026-11-18",
  },
  entreprises: {
    millesime: 2025,
    perimetre: "9 arrondissements municipaux",
    etablissements: 24076,
    salaries: 301972,
    urlTotal:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&where=code_commune%20in%20(%2269381%22%2C%2269382%22%2C%2269383%22%2C%2269384%22%2C%2269385%22%2C%2269386%22%2C%2269387%22%2C%2269388%22%2C%2269389%22)",
    urlSecteurs:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=secteur_na17%2C%20sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&group_by=secteur_na17&order_by=e%20desc&where=code_commune%20in%20(%2269381%22%2C%2269382%22%2C%2269383%22%2C%2269384%22%2C%2269385%22%2C%2269386%22%2C%2269387%22%2C%2269388%22%2C%2269389%22)&limit=20",
    source:
      "Urssaf, établissements employeurs et effectifs salariés du secteur privé, par commune et APE (au 31/12/2025)",
    consulteLe: "2026-11-18",
    secteurs: [
      {
        code: "MN",
        libelle: "Activités scientifiques, techniques et services administratifs",
        etablissements: 6611,
        salaries: 85795,
      },
      {
        code: "GZ",
        libelle: "Commerce",
        etablissements: 3974,
        salaries: 27499,
      },
      {
        code: "IZ",
        libelle: "Hébergement et restauration",
        etablissements: 2862,
        salaries: 22525,
      },
      {
        code: "RU",
        libelle: "Autres activités de services",
        etablissements: 2494,
        salaries: 14180,
      },
    ],
    infoCom: {
      etablissements: 1655,
      salaries: 33834,
    },
    extras: {
      transports: {
        etablissements: 4,
        salaries: 73,
      },
      agroalimentaire: {
        etablissements: 367,
        salaries: 3108,
      },
    },
  },
  institutions: [
    {
      nom: "Université Claude Bernard Lyon 1",
      categorie: "universite",
      url: "https://www.univ-lyon1.fr/",
      role: "université lyonnaise",
      consulteLe: "2026-12-02",
    },
    {
      nom: "Université Lumière Lyon 2",
      categorie: "universite",
      url: "https://www.univ-lyon2.fr/",
      role: "université lyonnaise de sciences humaines et sociales",
      consulteLe: "2026-12-02",
    },
    {
      nom: "Axelera",
      categorie: "pole",
      url: "https://www.axelera.org/fr",
      role: "pôle de compétitivité de la chimie et de l’environnement",
      consulteLe: "2026-12-02",
    },
    {
      nom: "Aéroport Lyon-Saint-Exupéry",
      categorie: "aeroport",
      url: "https://www.lyonaeroports.com/",
      role: "aéroport de la région lyonnaise",
      consulteLe: "2026-12-02",
    },
  ],
  prose: {
    tissu:
      "Lyon, pour l’Urssaf, c’est la somme de neuf arrondissements : 24 076 établissements employeurs privés et 301 972 salariés au 31 décembre 2025. Les activités scientifiques, techniques et les services administratifs pèsent 6 611 établissements et 85 795 salariés, loin devant le commerce (3 974 établissements, 27 499 salariés). Suivent l’hébergement-restauration (2 862) et les autres services (2 494). Un ordre de grandeur frappe : ce premier secteur emploie à lui seul plus de trois fois les salariés du commerce. L’information et la communication occupent 33 834 personnes dans 1 655 établissements, l’agroalimentaire 3 108 dans 367.",
    ecosysteme:
      "Deux universités servent de balises : Claude Bernard Lyon 1, et Lumière Lyon 2, cette dernière tournée vers les sciences humaines et sociales. Axelera, pôle de compétitivité, se décrit comme un lieu où se retrouvent acteurs de l’industrie, de la chimie et de la formation autour de la chimie et de l’environnement. Le site de l’aéroport Lyon-Saint-Exupéry propose réservation de billets, parking et information des vols en temps réel. Ces organismes décrivent un territoire, rien de plus : aucun accord ne nous lie à eux, et aucune société privée n’est mentionnée, pour ne pas laisser croire à une référence client.",
    zone: "La Métropole de Lyon réunit 58 communes et 1 433 613 habitants. On y trouve Bron, Caluire-et-Cuire, Écully, Saint-Priest, Vaulx-en-Velin, Vénissieux, Décines-Charpieu, Meyzieu, Givors et Champagne-au-Mont-d'Or. Il n’y a pas de bureau Axion-IA à Lyon : l’audit du matin, de 2 à 4 h selon l’entreprise, puis la formation de l’après-midi, 4 h pour 15 personnes au plus, se tiennent dans une salle de votre entreprise. Un premier échange de 45 minutes, le Diagnostic IA gratuit, choisit l’adresse, le jour et le nombre de participants.",
  },
  faqLocale: [
    {
      q: "Quel est le profil des entreprises lyonnaises ?",
      a: "Un profil de bureau : l’Urssaf compte 6 611 établissements d’activités scientifiques, techniques et de services administratifs, contre 3 974 commerces, 2 862 établissements d’hébergement-restauration et 2 494 d’autres services. L’information et la communication totalisent 33 834 salariés. Pour une petite structure lyonnaise, cela signifie que l’IA se joue d’abord sur les courriels, les devis, les comptes rendus et les plannings, bien plus que sur des machines ou des chaînes de fabrication.",
    },
    {
      q: "La journée se tient-elle à Vénissieux, à Rillieux-la-Pape ou à Givors ?",
      a: "Oui : les 58 communes de la métropole sont concernées, de Givors à Rillieux-la-Pape en passant par Vénissieux, Saint-Genis-Laval, Oullins-Pierre-Bénite et Tassin-la-Demi-Lune. La journée se déroule dans vos locaux, puisque nous n’avons pas de bureau à Lyon. L’adresse, la date et le nombre de participants sont arrêtés pendant le Diagnostic IA gratuit de 45 minutes, avant tout engagement de votre part.",
    },
    {
      q: "Que savez-vous de l’écosystème d’innovation lyonnais ?",
      a: "Seulement ce que disent les sites officiels : Claude Bernard Lyon 1 et Lumière Lyon 2 pour l’enseignement supérieur, Axelera pour la chimie et l’environnement, l’aéroport Lyon-Saint-Exupéry pour le voyage. Aucun partenariat ne nous lie à eux et nous ne citons aucune société privée. Chaque adresse web, avec sa date de relecture, figure en bas de page ; vérifiez-les plutôt que de nous croire sur parole.",
    },
  ],
  identite: {
    consulteLe: "2026-12-03",
    paragraphes: [
      {
        texte:
          "Le site historique de Lyon, inscrit au patrimoine mondial de l’UNESCO en 1998, couvre 427 hectares : la colline de Fourvière, le Vieux-Lyon, les pentes de la Croix-Rousse et la presqu’île jusqu’à Ainay. Sur la Croix-Rousse, les logements de canuts, les ouvriers de la soie, rappellent que bien des entreprises lyonnaises sont nées d’un atelier ; la Maison des Canuts y fait toujours voir des métiers à tisser.",
        sources: [
          "https://whc.unesco.org/fr/list/00872/",
          "https://www.lyon.fr/node/851616",
          "https://www.visiterlyon.com/decouvrir/sites-et-monuments/sites-et-monuments-remarquables/lyon-patrimoine-mondial-de-l-unesco",
          "https://www.lyon.fr/lieu/musees/maison-des-canuts-musee-du-tissage",
        ],
      },
      {
        texte:
          "Les Halles de Lyon - Paul Bocuse occupent leur emplacement actuel, cours Lafayette à la Part-Dieu, depuis 1971 ; on y croise les mêmes visages d’un jour à l’autre. Début décembre, la Fête des Lumières, du 5 au 8 décembre en 2026, remplit le centre : mieux vaut caler ses rendez-vous avant ou après ces quatre soirs.",
        sources: [
          "https://www.lyon.fr/lieu/halles/halles-de-lyon-paul-bocuse",
          "https://www.visiterlyon.com/sortir/les-grands-evenements/fete-des-lumieres",
        ],
      },
      {
        texte:
          "À Villeurbanne, commune voisine, le quartier des Gratte-Ciel, centre urbain d’immeubles à gradins dessiné par l’architecte Morice Leroux avec le maire Lazare Goujon, achevé dans les années 1930, est l’un des repères de l’agglomération.",
        sources: [
          "https://www.visiterlyon.com/decouvrir/sites-et-monuments/contemporain/le-quartier-des-gratte-ciel",
          "https://www.grandlyon.com/fileadmin/user_upload/media/pdf/espace-presse/dp/2019/20190712_gratte-ciel-centre-ville.pdf",
        ],
      },
    ],
  },
};
