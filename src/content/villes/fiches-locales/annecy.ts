// Fiche locale Annecy : chiffres Urssaf (open.urssaf.fr) et geo.api.gouv.fr relevés le 2026-12-02.
// Aucun chiffre sans source (voir les champs url*) ; la prose ne reprend que ces champs.
import type { FicheLocale } from "./types";

export const FICHE_ANNECY: FicheLocale = {
  slug: "annecy",
  nomVille: "Annecy",
  dateFiche: "2026-12-02",
  population: {
    valeur: 132117,
    source: "INSEE, population municipale, via geo.api.gouv.fr",
    url: "https://geo.api.gouv.fr/communes/74010?fields=nom,population,epci",
    consulteLe: "2026-12-02",
  },
  epci: {
    nom: "CA du Grand Annecy",
    code: "200066793",
    population: 213415,
    nombreCommunes: 34,
    source: "geo.api.gouv.fr (intercommunalités)",
    url: "https://geo.api.gouv.fr/epcis/200066793/communes?fields=nom,code,population",
    urlPopulation: "https://geo.api.gouv.fr/epcis/200066793?fields=nom,population",
    communes: [
      "Alby-sur-Chéran",
      "Allèves",
      "Annecy",
      "Argonay",
      "Bluffy",
      "Chainaz-les-Frasses",
      "Chapeiry",
      "Charvonnex",
      "Chavanod",
      "Cusy",
      "Duingt",
      "Entrevernes",
      "Epagny Metz-Tessy",
      "Fillière",
      "Groisy",
      "Gruffy",
      "Héry-sur-Alby",
      "La Chapelle-Saint-Maurice",
      "Leschaux",
      "Menthon-Saint-Bernard",
      "Montagny-les-Lanches",
      "Mûres",
      "Nâves-Parmelan",
      "Poisy",
      "Quintal",
      "Saint-Eustache",
      "Saint-Félix",
      "Saint-Jorioz",
      "Saint-Sylvestre",
      "Sevrier",
      "Talloires-Montmin",
      "Veyrier-du-Lac",
      "Villaz",
      "Viuz-la-Chiésaz",
    ],
    consulteLe: "2026-12-02",
  },
  entreprises: {
    millesime: 2025,
    perimetre: "commune",
    etablissements: 5343,
    salaries: 50913,
    urlTotal:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&where=code_commune%20in%20(%2274010%22)",
    urlSecteurs:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=secteur_na17%2C%20sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&group_by=secteur_na17&order_by=e%20desc&where=code_commune%20in%20(%2274010%22)&limit=20",
    source:
      "Urssaf, établissements employeurs et effectifs salariés du secteur privé, par commune et APE (au 31/12/2025)",
    consulteLe: "2026-12-02",
    secteurs: [
      {
        code: "GZ",
        libelle: "Commerce",
        etablissements: 1195,
        salaries: 9266,
      },
      {
        code: "MN",
        libelle: "Activités scientifiques, techniques et services administratifs",
        etablissements: 1098,
        salaries: 9177,
      },
      {
        code: "IZ",
        libelle: "Hébergement et restauration",
        etablissements: 559,
        salaries: 4707,
      },
      {
        code: "RU",
        libelle: "Autres activités de services",
        etablissements: 491,
        salaries: 2796,
      },
      {
        code: "FZ",
        libelle: "Construction",
        etablissements: 470,
        salaries: 3623,
      },
      {
        code: "OQ",
        libelle: "Administration, enseignement, santé et action sociale (part privée)",
        etablissements: 449,
        salaries: 7179,
      },
    ],
    infoCom: {
      etablissements: 177,
      salaries: 2007,
    },
    extras: {
      transports: {
        etablissements: 122,
        salaries: 2093,
      },
      agroalimentaire: {
        etablissements: 86,
        salaries: 954,
      },
    },
  },
  institutions: [
    {
      nom: "Université Savoie Mont Blanc",
      categorie: "universite",
      url: "https://www.univ-smb.fr/",
      role: "université pluridisciplinaire sur trois campus, dont Annecy",
      consulteLe: "2026-12-02",
    },
    {
      nom: "IUT d’Annecy",
      categorie: "ecole",
      url: "https://www.univ-smb.fr/iut-annecy/",
      role: "institut universitaire de technologie de l’université",
      consulteLe: "2026-12-02",
    },
    {
      nom: "Polytech Annecy-Chambéry",
      categorie: "ecole",
      url: "https://www.univ-smb.fr/polytech/",
      role: "école publique d’ingénieurs, avec un site à Annecy-le-Vieux",
      consulteLe: "2026-12-02",
    },
  ],
  prose: {
    tissu:
      "Annecy possède un tissu où deux familles se suivent de très près. L’Urssaf y inscrit, à la fin de l’année 2025, 1 195 établissements de commerce occupant 9 266 salariés, puis 1 098 établissements de services scientifiques et administratifs, pour 9 177 salariés. Tous secteurs réunis, le privé employeur annécien représente 5 343 établissements, où travaillent 50 913 personnes. L’hébergement et la restauration comptent pour leur part 559 établissements et 4 707 salariés, la santé, l’enseignement et l’action sociale privés 7 179 salariés. La construction apporte 470 employeurs ; l’information et la communication en comptent 177. Voilà un territoire à la fois marchand, tertiaire et tourné vers l’accueil, où le bâtiment garde sa place, sans qu’un seul bloc écrase les autres.",
    ecosysteme:
      "L’Université Savoie Mont Blanc annonce trois campus pluridisciplinaires, à Annecy, Chambéry et Le Bourget-du-Lac. Son IUT d’Annecy affiche notamment l’informatique, les techniques de commercialisation, les mesures physiques, la gestion des entreprises ou encore les métiers de l’industrie et du sport outdoor. Polytech Annecy-Chambéry, école publique d’ingénieurs, dispose d’un site à Annecy-le-Vieux et d’un autre au Bourget-du-Lac. Aucun partenariat ne nous lie à ces établissements.",
    zone: "Sur les 213 415 personnes que loge le Grand Annecy, à travers 34 communes, 132 117 vivent à Annecy même. Sevrier, Argonay, Epagny Metz-Tessy, Fillière ou Poisy en sont membres. Faute de bureau annécien, tout se déroule à votre adresse : on commence par observer vos habitudes de travail lors d’un audit de 2 à 4 h, puis 4 h de formation pour un groupe qui ne dépasse pas 15 personnes. En amont, notre Diagnostic IA gratuit et facultatif (45 minutes, en visio ou par téléphone) sert à vérifier que la démarche vous convient.",
  },
  faqLocale: [
    {
      q: "Une boutique annécienne a-t-elle intérêt à essayer ?",
      a: "Oui, dès lors que des tâches se répètent : messages aux clients, fiches produits, plannings, courriers aux fournisseurs. D’après l’Urssaf, on trouve à Annecy 1 195 employeurs commerçants, auxquels s’ajoutent 559 hôtels, bars ou restaurants. Nous ne présumons rien de votre calendrier : l’audit du matin recense vos gestes réels, puis l’après-midi montre comment les préparer plus vite avec un assistant, sous votre contrôle.",
    },
    {
      q: "Poisy, Sevrier ou Fillière sont-elles concernées par la journée ?",
      a: "Elles le sont, comme chacune des 34 communes du Grand Annecy. Vous n’avez pas à vous rendre en ville : vous nous accueillez chez vous. Prévoyez simplement les personnes qui manipulent le plus de texte au quotidien, 15 au plus pour la formation. Le jour exact est choisi après le Diagnostic IA gratuit, quand les attentes sont devenues claires.",
    },
    {
      q: "Les bureaux d’études et cabinets sont-ils nombreux sur place ?",
      a: "La catégorie baptisée « scientifique, technique et administrative », qui les inclut avec d’autres métiers, compte 1 098 établissements, pour un effectif de 9 177 salariés selon le relevé Urssaf de fin 2025. Le détail par profession n’est pas dans ce relevé et nous ne le devinons pas. Pour un cabinet, les pistes à examiner sont souvent la recherche dans les dossiers, les comptes rendus et les premiers jets de propositions.",
    },
  ],
  identite: {
    consulteLe: "2026-12-03",
    paragraphes: [
      {
        texte:
          "Le vieil Annecy se parcourt le long du Thiou et du canal du Vassé, le Thiou étant l’une des plus courtes rivières de France ; sur son îlot, le Palais de l’Isle, du XIIᵉ siècle, a été tour à tour résidence seigneuriale, tribunal, atelier monétaire et prison. On y règle un rendez-vous à pied, au bord de l’eau, plutôt qu’en voiture.",
        sources: [
          "https://www.auvergne-rhone-alpes.developpement-durable.gouv.fr/IMG/pdf/canaux_du_thiou_et_du_vasse-_plaquette_de_presentation.pdf",
          "https://en.lac-annecy.com/must-sees/the-old-town-of-annecy/",
        ],
      },
      {
        texte:
          "Le marché de la vieille ville se tient les mardis, vendredis et dimanches matin à l’angle des rues Sainte-Claire et de la République, rendez-vous des commerçants et des habitués. En juin, le Festival international du film d’animation d’Annecy remplit la ville ; l’édition 2026 s’est tenue du 21 au 27 juin, avec le marché Mifa du 23 au 26 juin.",
        sources: [
          "https://www.annecy-ville.fr/ville-annecy/les-marches-dannecy/",
          "https://www.annecyfestival.com/en/news/date-change-2026",
        ],
      },
    ],
  },
};
