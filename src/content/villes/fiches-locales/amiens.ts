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
      "La photographie amiénoise de l’Urssaf, arrêtée au 31 décembre 2025, recense, hors fonction publique, 3 413 employeurs réunissant 45 113 postes. Le commerce vient d’abord, avec 695 magasins ou négoces faisant travailler 5 205 personnes, suivi de près par les prestations scientifiques et administratives (578 et 8 343). Mais le plus gros réservoir d’emplois se trouve ailleurs : santé, enseignement et action sociale privés rémunèrent 9 270 personnes, réparties entre 437 organismes. Les autres services en regroupent 482, la restauration et les hôtels 410. Les banques et assurances, avec 189 adresses, ferment la marche des grands blocs. Amiens combine donc petits points de vente, services nombreux et un secteur du soin et de l’enseignement privé très employeur.",
    ecosysteme:
      "Trois organismes picards ont été vérifiés à leur source. L’Université de Picardie Jules Verne délivre licences, masters et doctorats, aussi bien en formation initiale qu’en formation continue. L’École supérieure d’art et de design d’Amiens met en avant le design graphique et numérique ainsi que les images animées. La CCI Amiens-Picardie traite de la création d’entreprise, de la performance commerciale, de la mise en réseau et du numérique. Un dirigeant qui débute peut les contacter directement ; pour notre part, nous n’avons signé aucune alliance avec eux et ne nommons aucune société implantée dans la ville.",
    zone: "Amiens Métropole compte 39 communes, 184 392 habitants et, au centre, 136 449 Amiénois. Longueau, Camon, Rivery, Boves ou Salouël s’y rattachent. Axion-IA ne tient pas de permanence picarde ; c’est votre établissement qui sert de salle de travail. La matinée est prise par l’audit, entre 2 et 4 h, puis une session de formation de 4 h pour un maximum de 15 personnes. Pour démarrer, un entretien gratuit appelé Diagnostic IA, d’une durée de 45 minutes, permet de cerner l’activité, les irritants quotidiens et les personnes à réunir.",
  },
  faqLocale: [
    {
      q: "La CCI Amiens-Picardie intervient-elle dans votre journée ?",
      a: "Non, elle n’y participe pas et ne la propose pas. Elle apparaît comme repère officiel, car son site mentionne le numérique et la création d’entreprise parmi ses sujets. La journée reste une prestation d’Axion-IA, conduite chez le client. Pour les dispositifs de la chambre consulaire, interrogez-la directement : nous ne parlons pas en son nom et ne résumons pas ses offres.",
    },
    {
      q: "Peut-on venir de Longueau ou de Camon avec une petite équipe ?",
      a: "La commune importe peu tant qu’elle figure parmi les 39 de l’agglomération, ce qui est le cas de ces deux-là. Une équipe de deux ou trois personnes suffit pour démarrer ; la formation s’arrête à 15. Plus le groupe est réduit, plus chacun peut manipuler ses propres fichiers et poser des questions précises sur son métier pendant l’après-midi.",
    },
    {
      q: "Quelle place pour une entreprise de transport amiénoise ?",
      a: "L’Urssaf dénombre 95 établissements de transports et 2 820 salariés sur la commune. Une entreprise de ce secteur peut venir avec ses courriels de clients, ses lettres de réclamation ou ses consignes aux conducteurs, une fois les noms retirés. Nous ne touchons pas à vos logiciels de tournée : la journée porte sur les écrits courants et sur la manière de les rédiger plus vite.",
    },
  ],
};
