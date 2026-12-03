// Fiche locale Clermont-Ferrand : chiffres Urssaf (open.urssaf.fr) et geo.api.gouv.fr relevés le 2026-12-02.
// Aucun chiffre sans source (voir les champs url*) ; la prose ne reprend que ces champs.
import type { FicheLocale } from "./types";

export const FICHE_CLERMONT_FERRAND: FicheLocale = {
  slug: "clermont-ferrand",
  nomVille: "Clermont-Ferrand",
  dateFiche: "2026-12-02",
  population: {
    valeur: 146351,
    source: "INSEE, population municipale, via geo.api.gouv.fr",
    url: "https://geo.api.gouv.fr/communes/63113?fields=nom,population,epci",
    consulteLe: "2026-12-02",
  },
  epci: {
    nom: "Clermont Auvergne Métropole",
    code: "246300701",
    population: 295488,
    nombreCommunes: 21,
    source: "geo.api.gouv.fr (intercommunalités)",
    url: "https://geo.api.gouv.fr/epcis/246300701/communes?fields=nom,code,population",
    urlPopulation: "https://geo.api.gouv.fr/epcis/246300701?fields=nom,population",
    communes: [
      "Aubière",
      "Aulnat",
      "Beaumont",
      "Blanzat",
      "Cébazat",
      "Ceyrat",
      "Chamalières",
      "Châteaugay",
      "Clermont-Ferrand",
      "Cournon-d'Auvergne",
      "Durtol",
      "Gerzat",
      "Le Cendre",
      "Lempdes",
      "Nohanent",
      "Orcines",
      "Pérignat-lès-Sarliève",
      "Pont-du-Château",
      "Romagnat",
      "Royat",
      "Saint-Genès-Champanelle",
    ],
    consulteLe: "2026-12-02",
  },
  entreprises: {
    millesime: 2025,
    perimetre: "commune",
    etablissements: 5027,
    salaries: 72007,
    urlTotal:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&where=code_commune%20in%20(%2263113%22)",
    urlSecteurs:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=secteur_na17%2C%20sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&group_by=secteur_na17&order_by=e%20desc&where=code_commune%20in%20(%2263113%22)&limit=20",
    source:
      "Urssaf, établissements employeurs et effectifs salariés du secteur privé, par commune et APE (au 31/12/2025)",
    consulteLe: "2026-12-02",
    secteurs: [
      {
        code: "MN",
        libelle: "Activités scientifiques, techniques et services administratifs",
        etablissements: 1030,
        salaries: 12686,
      },
      {
        code: "GZ",
        libelle: "Commerce",
        etablissements: 1024,
        salaries: 9478,
      },
      {
        code: "IZ",
        libelle: "Hébergement et restauration",
        etablissements: 642,
        salaries: 4748,
      },
      {
        code: "RU",
        libelle: "Autres activités de services",
        etablissements: 607,
        salaries: 3139,
      },
      {
        code: "OQ",
        libelle: "Administration, enseignement, santé et action sociale (part privée)",
        etablissements: 511,
        salaries: 11661,
      },
    ],
    infoCom: {
      etablissements: 183,
      salaries: 2851,
    },
    extras: {
      transports: {
        etablissements: 1,
        salaries: 1,
      },
      agroalimentaire: {
        etablissements: 64,
        salaries: 751,
      },
    },
  },
  institutions: [
    {
      nom: "Université Clermont Auvergne",
      categorie: "universite",
      url: "https://www.uca.fr/",
      role: "université de plein exercice qui se dit actrice du développement territorial",
      consulteLe: "2026-12-02",
    },
    {
      nom: "Clermont Auvergne INP",
      categorie: "ecole",
      url: "https://www.clermont-auvergne-inp.fr/",
      role: "établissement qui fédère trois grandes écoles d’ingénieurs et dix spécialités",
      consulteLe: "2026-12-02",
    },
    {
      nom: "Aéroport de Clermont-Ferrand",
      categorie: "aeroport",
      url: "https://www.clermont-aeroport.com/",
      role: "aéroport de Clermont-Ferrand, présenté sur le site de VINCI Airports",
      consulteLe: "2026-12-02",
    },
  ],
  prose: {
    tissu:
      "Selon l’Urssaf, 72 007 salariés travaillent à la fin de 2025 dans les 5 027 établissements du privé clermontois. Le podium se joue à un établissement près : pôle scientifique et technique (1 030), commerce (1 024), ensuite l’hébergement-restauration (642) et les autres services (607). Un autre poids lourd se cache dans le tableau : le groupe santé, enseignement et action sociale du privé ne compte que 511 établissements, mais 11 661 salariés, bien plus que le commerce (9 478). L’agroalimentaire garde 64 établissements.",
    ecosysteme:
      "Côté formation, l’Université Clermont Auvergne se dit actrice du développement territorial et revendique le statut d’université de plein exercice. Clermont Auvergne INP fédère trois grandes écoles d’ingénieurs et dix spécialités, en lien avec le monde industriel d’après sa présentation. Pour les voyageurs, l’aéroport de Clermont-Ferrand est décrit sur le site de VINCI Airports. Rien ne nous lie à ces trois acteurs ; leurs pages officielles, à la date de consultation, servent seulement de repères au territoire.",
    zone: "Clermont Auvergne Métropole réunit 295 488 habitants dans 21 communes : Aubière, Blanzat, Chamalières, Cournon-d’Auvergne, Le Cendre, Orcines, Romagnat et leurs voisines. La Journée IA se déroule dans vos locaux, qu’ils soient installés au cœur de Clermont-Ferrand ou dans une commune voisine. Nous n’entretenons aucune antenne en Auvergne : c’est l’équipe qui fait le chemin, après un premier échange gratuit qui fixe l’adresse et le jour.",
  },
  faqLocale: [
    {
      q: "Quel secteur pèse le plus lourd à Clermont-Ferrand ?",
      a: "Cela dépend de la mesure retenue. En nombre d’établissements, le pôle scientifique et technique (1 030) devance d’un rien le commerce (1 024). En emploi, le groupe santé, enseignement et action sociale culmine à 11 661 salariés. Peu importe votre branche : la journée part des dossiers que vous traitez chaque semaine, pas d’un secteur type.",
    },
    {
      q: "Votre équipe vient-elle à Chamalières ou à Cournon-d’Auvergne ?",
      a: "Oui, comme dans chacune des 21 communes de la métropole clermontoise, d’Aubière à Romagnat. Aucune antenne auvergnate n’existe : nous nous rendons chez le client. Pour choisir la date, un entretien gratuit de 45 minutes précède toute décision ; vous gardez la main sur le calendrier comme sur l’adresse retenue.",
    },
    {
      q: "Quelles institutions publiques repérer autour de Clermont-Ferrand ?",
      a: "L’Université Clermont Auvergne, Clermont Auvergne INP, qui fédère trois grandes écoles d’ingénieurs, et l’aéroport de Clermont-Ferrand, décrit par VINCI Airports. Chaque description vient de leur site officiel et n’engage que lui. Nous ne recevons rien de ces acteurs ; leurs liens, en bas de page, vous laissent explorer leur offre.",
    },
  ],
  identite: {
    consulteLe: "2026-12-03",
    paragraphes: [
      {
        texte:
          "À l’ouest de la ville, la chaîne des Puys et la faille de Limagne, avec leurs 80 volcans, sont inscrites au patrimoine mondial de l’UNESCO depuis le 2 juillet 2018 : un paysage que l’on voit de la ville et qui fait partie du cadre quotidien des dirigeants du territoire.",
        sources: [
          "https://www.culture.gouv.fr/actualites/Patrimoine-mondial-de-l-Unesco-une-victoire-volcanique",
          "https://puy-de-dome.fr/fileadmin/user_upload/Depliant_programme_grand_public_-_50_ans_Patrimoine_Mondial.pdf",
        ],
      },
      {
        texte:
          "Michelin a fait de Clermont-Ferrand sa ville d’attache à partir de 1889, et son siège s’y trouve toujours ; L’Aventure Michelin, ouverte le 23 janvier 2009 sur le site de Cataroux, raconte cette histoire industrielle que presque chaque famille du coin a croisée.",
        sources: [
          "https://laventure.michelin.com/wp-content/uploads/2026/02/Dossier-de-Presse-LAventure-Michelin-2025.pdf",
        ],
      },
      {
        texte:
          "Chaque hiver, le Festival international du court métrage anime la ville ; sa 49ᵉ édition est annoncée du 29 janvier au 6 février 2027, un moment où les hôtels et les salles se remplissent et où mieux vaut caler ses échéances avant.",
        sources: [
          "https://www.lecourt-clermont.org/wp-content/uploads/2026/04/FR-Reglement-international-2027.pdf",
          "https://www.lecourt-clermont.org/en/pros/press/",
        ],
      },
    ],
  },
};
