// Fiche locale Le Mans : chiffres Urssaf (open.urssaf.fr) et geo.api.gouv.fr relevés le 2026-12-02.
// Aucun chiffre sans source (voir les champs url*) ; la prose ne reprend que ces champs.
import type { FicheLocale } from "./types";

export const FICHE_LE_MANS: FicheLocale = {
  slug: "le-mans",
  nomVille: "Le Mans",
  dateFiche: "2026-12-02",
  population: {
    valeur: 146249,
    source: "INSEE, population municipale, via geo.api.gouv.fr",
    url: "https://geo.api.gouv.fr/communes/72181?fields=nom,population,epci",
    consulteLe: "2026-12-02",
  },
  epci: {
    nom: "CU Le Mans Métropole",
    code: "247200132",
    population: 210805,
    nombreCommunes: 20,
    source: "geo.api.gouv.fr (intercommunalités)",
    url: "https://geo.api.gouv.fr/epcis/247200132/communes?fields=nom,code,population",
    urlPopulation: "https://geo.api.gouv.fr/epcis/247200132?fields=nom,population",
    communes: [
      "Aigné",
      "Allonnes",
      "Arnage",
      "Champagné",
      "Chaufour-Notre-Dame",
      "Coulaines",
      "Fatines",
      "Fay",
      "La Chapelle-Saint-Aubin",
      "La Milesse",
      "Le Mans",
      "Mulsanne",
      "Pruillé-le-Chétif",
      "Rouillon",
      "Ruaudin",
      "Saint-Georges-du-Bois",
      "Saint-Saturnin",
      "Sargé-lès-le-Mans",
      "Trangé",
      "Yvré-l'Évêque",
    ],
    consulteLe: "2026-12-02",
  },
  entreprises: {
    millesime: 2025,
    perimetre: "commune",
    etablissements: 4123,
    salaries: 58572,
    urlTotal:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&where=code_commune%20in%20(%2272181%22)",
    urlSecteurs:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=secteur_na17%2C%20sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&group_by=secteur_na17&order_by=e%20desc&where=code_commune%20in%20(%2272181%22)&limit=20",
    source:
      "Urssaf, établissements employeurs et effectifs salariés du secteur privé, par commune et APE (au 31/12/2025)",
    consulteLe: "2026-12-02",
    secteurs: [
      {
        code: "GZ",
        libelle: "Commerce",
        etablissements: 798,
        salaries: 7753,
      },
      {
        code: "MN",
        libelle: "Activités scientifiques, techniques et services administratifs",
        etablissements: 797,
        salaries: 10635,
      },
      {
        code: "RU",
        libelle: "Autres activités de services",
        etablissements: 561,
        salaries: 3066,
      },
      {
        code: "OQ",
        libelle: "Administration, enseignement, santé et action sociale (part privée)",
        etablissements: 540,
        salaries: 10784,
      },
      {
        code: "IZ",
        libelle: "Hébergement et restauration",
        etablissements: 400,
        salaries: 3069,
      },
      {
        code: "KZ",
        libelle: "Activités financières et d'assurance",
        etablissements: 272,
        salaries: 6304,
      },
    ],
    infoCom: {
      etablissements: 113,
      salaries: 1732,
    },
    extras: {
      transports: {
        etablissements: 107,
        salaries: 4506,
      },
      agroalimentaire: {
        etablissements: 84,
        salaries: 770,
      },
    },
  },
  institutions: [
    {
      nom: "Le Mans Université",
      categorie: "universite",
      url: "https://www.univ-lemans.fr/fr/index.html",
      role: "université pluridisciplinaire implantée au Mans et à Laval",
      consulteLe: "2026-12-02",
    },
    {
      nom: "ENSIM",
      categorie: "ecole",
      url: "https://ensim.univ-lemans.fr/fr/index.html",
      role: "école d’ingénieurs de Le Mans Université",
      consulteLe: "2026-12-02",
    },
    {
      nom: "ESAD TALM",
      categorie: "ecole",
      url: "https://esad-talm.fr/",
      role: "école supérieure d’art et de design de Tours, Angers et du Mans",
      consulteLe: "2026-12-02",
    },
  ],
  prose: {
    tissu:
      "Deux chiffres manceaux se tiennent dans un mouchoir : 798 commerces employeurs d’un côté, 797 établissements scientifiques et administratifs de l’autre. Le second groupe pèse toutefois plus lourd en effectifs : 10 635 postes, là où les boutiques en offrent 7 753. La santé privée, l’enseignement et le social le dépassent même avec 10 784 personnes. Autre signature locale : banques et assureurs, dont 272 agences ou sièges font vivre 6 304 actifs. Pour le total, l’Urssaf arrête à fin 2025 un compte de 4 123 employeurs, représentant 58 572 emplois. On remarque enfin des transporteurs peu nombreux, 107, mais qui salarient 4 506 personnes, dans un paysage où l’hôtellerie-restauration garde 400 employeurs.",
    ecosysteme:
      "Le paysage de la formation supérieure se découvre à travers trois pages institutionnelles. Le Mans Université, pluridisciplinaire, est présente au Mans et à Laval. Son école d’ingénieurs, l’ENSIM, propose en cycle ingénieur l’acoustique et instrumentation ainsi que l’informatique. L’ESAD TALM rassemble trois sites d’art et de design, à Tours, Angers et Le Mans, avec des options art et design et une mention consacrée à la conservation-restauration. Nous les signalons comme jalons du territoire, rien de plus : pas de convention, pas de parrainage, et aucun nom d’employeur privé n’est avancé dans cette fiche.",
    zone: "Autour des 146 249 Manceaux, Le Mans Métropole associe 20 communes, soit 210 805 habitants au total. Allonnes, Coulaines, Arnage, Mulsanne ou Yvré-l’Évêque en font partie. Pas d’antenne sarthoise à notre nom : la journée s’organise sous votre toit. Son premier temps est un audit (sa longueur, 2 à 4 h, dépend de la taille), qui observe où le temps s’évapore, et se poursuit par 4 h de formation ouverte à 15 participants, pas davantage. Un Diagnostic IA offert, trois quarts d’heure à distance, précède toujours la prise de date.",
  },
  faqLocale: [
    {
      q: "Une agence d’assurance mancelle est-elle un bon candidat ?",
      a: "Elle peut l’être, car la correspondance et la relecture de documents y reviennent sans cesse. Au Mans, cette branche représente 6 304 emplois chez 272 employeurs, d’après le relevé Urssaf de fin 2025. Les informations personnelles de vos assurés restent hors des outils de démonstration : nous travaillons sur des modèles fictifs, avec des règles écrites pour savoir quoi saisir ou non.",
    },
    {
      q: "Arnage, Mulsanne ou Coulaines entrent-elles dans le périmètre ?",
      a: "Oui, ces communes appartiennent à Le Mans Métropole, qui en compte 20. Ce rattachement n’impose aucune démarche particulière : indiquez votre adresse au moment de l’appel préparatoire. La formation accueille 15 personnes au maximum, et l’audit du matin peut inclure des collègues qui ne la suivront pas, afin de comprendre comment circulent les demandes entre les services.",
    },
    {
      q: "Et si notre atelier industriel produit peu de texte ?",
      a: "Il en produit souvent plus qu’on ne croit : consignes de poste, comptes rendus de réunion, réponses aux clients, fiches de maintenance. Une petite unité de fabrication a d’autres besoins qu’un grand site. L’audit tranche : si aucun usage sérieux n’apparaît, nous vous le dirons franchement.",
    },
  ],
};
