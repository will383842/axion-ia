// Fiche locale Amiens : chiffres Urssaf (open.urssaf.fr) et geo.api.gouv.fr relevés le 2026-12-02.
// Aucun chiffre sans source (voir les champs url*) ; la prose ne reprend que ces champs.
import type { FicheLocale } from "./types";

export const FICHE_AMIENS: FicheLocale = {
  slug: "amiens",
  nomVille: "Amiens",
  dateFiche: "2026-12-02",
  population: {
    valeur: 136449,
    source: "INSEE, population municipale, via geo.api.gouv.fr",
    url: "https://geo.api.gouv.fr/communes/80021?fields=nom,population,epci",
    consulteLe: "2026-12-02",
  },
  epci: {
    nom: "CA Amiens Métropole",
    code: "248000531",
    population: 184392,
    nombreCommunes: 39,
    source: "geo.api.gouv.fr (intercommunalités)",
    url: "https://geo.api.gouv.fr/epcis/248000531/communes?fields=nom,code,population",
    urlPopulation: "https://geo.api.gouv.fr/epcis/248000531?fields=nom,population",
    communes: [
      "Allonville",
      "Amiens",
      "Bertangles",
      "Blangy-Tronville",
      "Bovelles",
      "Boves",
      "Cagny",
      "Camon",
      "Cardonnette",
      "Clairy-Saulchoix",
      "Creuse",
      "Dreuil-lès-Amiens",
      "Dury",
      "Estrées-sur-Noye",
      "Ferrières",
      "Glisy",
      "Grattepanche",
      "Guignemicourt",
      "Hébécourt",
      "Longueau",
      "Pissy",
      "Pont-de-Metz",
      "Poulainville",
      "Querrieu",
      "Remiencourt",
      "Revelles",
      "Rivery",
      "Rumigny",
      "Sains-en-Amiénois",
      "Saint-Fuscien",
      "Saint-Sauflieu",
      "Saint-Vaast-en-Chaussée",
      "Saleux",
      "Salouël",
      "Saveuse",
      "Seux",
      "Thézy-Glimont",
      "Vaux-en-Amiénois",
      "Vers-sur-Selle",
    ],
    consulteLe: "2026-12-02",
  },
  entreprises: {
    millesime: 2025,
    perimetre: "commune",
    etablissements: 3413,
    salaries: 45113,
    urlTotal:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&where=code_commune%20in%20(%2280021%22)",
    urlSecteurs:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=secteur_na17%2C%20sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&group_by=secteur_na17&order_by=e%20desc&where=code_commune%20in%20(%2280021%22)&limit=20",
    source:
      "Urssaf, établissements employeurs et effectifs salariés du secteur privé, par commune et APE (au 31/12/2025)",
    consulteLe: "2026-12-02",
    secteurs: [
      {
        code: "GZ",
        libelle: "Commerce",
        etablissements: 695,
        salaries: 5205,
      },
      {
        code: "MN",
        libelle: "Activités scientifiques, techniques et services administratifs",
        etablissements: 578,
        salaries: 8343,
      },
      {
        code: "RU",
        libelle: "Autres activités de services",
        etablissements: 482,
        salaries: 2461,
      },
      {
        code: "OQ",
        libelle: "Administration, enseignement, santé et action sociale (part privée)",
        etablissements: 437,
        salaries: 9270,
      },
      {
        code: "IZ",
        libelle: "Hébergement et restauration",
        etablissements: 410,
        salaries: 2994,
      },
      {
        code: "KZ",
        libelle: "Activités financières et d'assurance",
        etablissements: 189,
        salaries: 1599,
      },
    ],
    infoCom: {
      etablissements: 94,
      salaries: 1763,
    },
    extras: {
      transports: {
        etablissements: 95,
        salaries: 2820,
      },
      agroalimentaire: {
        etablissements: 54,
        salaries: 490,
      },
    },
  },
  institutions: [
    {
      nom: "Université de Picardie Jules Verne",
      categorie: "universite",
      url: "https://www.u-picardie.fr/",
      role: "université proposant licences, masters et doctorats, en formation initiale ou continue",
      consulteLe: "2026-12-02",
    },
    {
      nom: "École supérieure d’art et de design d’Amiens",
      categorie: "ecole",
      url: "https://esad-amiens.fr/",
      role: "école d’art et de design, dont design graphique et numérique",
      consulteLe: "2026-12-02",
    },
    {
      nom: "CCI Amiens-Picardie",
      categorie: "cci",
      url: "https://hautsdefrance.cci.fr/amiens-picardie/",
      role: "chambre de commerce et d’industrie en Hauts-de-France",
      consulteLe: "2026-12-02",
    },
  ],
  prose: {
    tissu:
      "Selon l’Urssaf, au 31 décembre 2025, le secteur privé amiénois totalise 3 413 établissements et 45 113 salariés. En tête, le commerce représente à lui seul 695 établissements et 5 205 salariés. Suivent de près les activités scientifiques et administratives, soit 578 établissements et 8 343 salariés au total. L’effectif le plus élevé se trouve toutefois dans la santé, l’enseignement et l’action sociale (part privée) : 437 établissements et 9 270 salariés. Quant aux autres services, ils regroupent 482 établissements et 2 461 salariés ; pour l’hébergement et la restauration, le total atteint 410 établissements et 2 994 salariés. Enfin, la finance et l’assurance occupent 189 établissements et 1 599 salariés. Amiens combine donc commerces, services nombreux et un secteur du soin et de l’enseignement privé très employeur.",
    ecosysteme:
      "L’Université de Picardie Jules Verne délivre licences, masters et doctorats, aussi bien en formation initiale qu’en formation continue. L’École supérieure d’art et de design d’Amiens met en avant le design graphique et numérique ainsi que les images animées. La CCI Amiens-Picardie traite de la création d’entreprise, de la performance commerciale, de la mise en réseau et du numérique. Aucun partenariat ne nous lie à ces établissements.",
    zone: "Amiens Métropole compte 39 communes, 184 392 habitants, dont 136 449 à Amiens. Longueau, Camon, Rivery, Boves ou Salouël s’y rattachent. Axion-IA ne tient pas de permanence picarde ; c’est votre établissement qui sert de salle de travail. La matinée est prise par l’audit, entre 2 et 4 h, puis une session de formation de 4 h pour un maximum de 15 personnes. Pour démarrer, un entretien gratuit appelé Diagnostic IA, d’une durée de 45 minutes, permet de cerner l’activité, les irritants quotidiens et les personnes à réunir.",
  },
  faqLocale: [
    {
      q: "La CCI Amiens-Picardie intervient-elle dans votre journée ?",
      a: "Non, elle n’y participe pas et ne la propose pas. Elle apparaît comme repère officiel, car son site mentionne le numérique et la création d’entreprise parmi ses sujets. La journée reste une prestation d’Axion-IA, conduite chez le client. Pour les dispositifs de la chambre consulaire, interrogez-la directement : nous ne parlons pas en son nom et ne résumons pas ses offres.",
    },
    {
      q: "Peut-on venir de Longueau ou de Camon avec une petite équipe ?",
      a: "La commune importe peu tant qu’elle figure parmi les 39 de l’agglomération, ce qui est le cas de ces deux-là. Une équipe de deux ou trois personnes suffit pour démarrer ; la formation accueille 15 personnes au maximum. Plus le groupe est réduit, plus chacun peut manipuler ses propres fichiers et poser des questions précises sur son métier pendant l’après-midi.",
    },
    {
      q: "Quelle place pour une entreprise de transport amiénoise ?",
      a: "L’Urssaf dénombre 95 établissements de transports et 2 820 salariés sur la commune. Une entreprise de ce secteur peut venir avec ses courriels de clients, ses lettres de réclamation ou ses consignes aux conducteurs, une fois les noms retirés. Nous ne touchons pas à vos logiciels de tournée : la journée porte sur les écrits courants et sur la manière de les rédiger plus vite.",
    },
  ],
  identite: {
    consulteLe: "2026-12-03",
    paragraphes: [
      {
        texte:
          "La cathédrale Notre-Dame, bâtie pour l’essentiel entre 1220 et 1288 et inscrite au patrimoine mondial de l’UNESCO en 1981, domine la ville : l’inventaire du patrimoine des Hauts-de-France lui donne la voûte la plus haute de France après Beauvais, et elle sert de point de repère à tous les rendez-vous du centre.",
        sources: [
          "https://whc.unesco.org/document/217898",
          "https://inventaire-qualif.hautsdefrance.fr/dossier/pdf/397b88aa-425b-4d37-a5bd-353d9cdffcbd/cathedrale-notre-dame-d-amiens-anciennes-basiliques-saint-firmin-et-sainte-marie.pdf",
        ],
      },
      {
        texte:
          "Les hortillonnages, jardins et maraîchages gagnés sur les marais, étendent environ 300 hectares traversés par quelque 65 km de canaux, les rieux ; il n’y reste que quelques hortillons, ce qui pose là la question de la transmission que bien des patrons du bassin amiénois connaissent pour leur propre entreprise.",
        sources: [
          "https://www.amiens-tourisme.com/sites/amiens-tourisme.qualif.faire-savoir.com/files/atoms/files/livret-hortillonnages_refonte_08-23_v2_2.pdf",
        ],
      },
      {
        texte:
          "Jules Verne, qui a habité la maison à la tour du 2 rue Charles Dubois avec sa famille dès 1882, a aussi siégé au conseil municipal d’Amiens à partir de 1888. Dans le quartier Saint-Leu, la maison de négoce textile fondée en 1794 par la famille Cosserat est devenue manufacture de velours : le tissage a longtemps fait vivre la ville.",
        sources: [
          "https://www.amiens.fr/content/download/61346/1180649/file/flyer-MDJV-EN.pdf",
          "https://inventaire.hautsdefrance.fr/dossier/pdf/7139cb73-afc7-4087-a718-56f19741fa8a/ancien-tissage-de-toiles-et-de-velours-dit-manufacture-de-velours-cosserat.pdf",
        ],
      },
    ],
  },
};
