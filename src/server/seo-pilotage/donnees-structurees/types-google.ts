import { TYPE_JOB_POSTING } from "../adaptateur/axion-lib-seo-job-posting";

/**
 * Types de données structurées : ce que Google en fait aujourd'hui (P-dc-1).
 * Un type « non affiché » reste valide en schema.org (utile aux moteurs d'IA) : il n'ouvre simplement
 * aucun résultat enrichi. Aucun chiffre, aucune donnée perso : des faits de documentation.
 */
export type StatutGoogle = "affiche" | "retire" | "restreint" | "non_affiche";

export interface TypeGoogle {
  readonly type: string;
  /** Google affiche-t-il un résultat enrichi pour ce type, pour un site comme le nôtre ? */
  readonly afficheParGoogle: boolean;
  readonly statut: StatutGoogle;
  /** Date de la décision de Google (AAAA ou AAAA-MM). */
  readonly date: string | null;
  readonly urlDoc: string;
  readonly note: string;
  /** Propriétés requises (au moins une valeur non vide). Un tableau interne = « l'une ou l'autre ». */
  readonly requis: ReadonlyArray<string | ReadonlyArray<string>>;
  /** Inéligibilité voulue : le champ manquant ferme le résultat enrichi, ce n'est pas une erreur. */
  readonly ineligibleVoulu?: boolean;
  /** Longueur admise d'un champ texte, en caractères. */
  readonly longueurs?: Readonly<Record<string, readonly [number, number]>>;
}

const DOC = "https://developers.google.com/search/docs/appearance/structured-data";

// Sources des quatre types ci-dessous : documentation Google lue le 14/12/2026, recoupée le
// 23/12/2026 par des extraits de recherche (pages non accessibles directement ce jour-là).

export const TYPES_GOOGLE: Readonly<Record<string, TypeGoogle>> = {
  FAQPage: {
    type: "FAQPage",
    afficheParGoogle: false,
    statut: "retire",
    date: "2026",
    urlDoc: `${DOC}/faqpage`,
    note: "Résultat enrichi FAQ retiré par Google en 2026 ; le balisage reste lisible par les moteurs d'IA.",
    requis: ["mainEntity"],
  },
  HowTo: {
    type: "HowTo",
    afficheParGoogle: false,
    statut: "retire",
    date: "2023",
    urlDoc: `${DOC}/how-to`,
    note: "Résultat enrichi HowTo retiré par Google en 2023.",
    requis: ["name", "step"],
  },
  QAPage: {
    type: "QAPage",
    afficheParGoogle: false,
    statut: "restreint",
    date: null,
    urlDoc: `${DOC}/qapage`,
    note: "Réservé aux pages de forum (question posée par des internautes, plusieurs réponses).",
    requis: ["mainEntity"],
  },
  Article: {
    type: "Article",
    afficheParGoogle: true,
    statut: "affiche",
    date: null,
    urlDoc: `${DOC}/article`,
    note: "Aucune propriété n'est strictement requise ; headline, image, dates et auteur sont recommandées.",
    requis: [],
  },
  BlogPosting: {
    type: "BlogPosting",
    afficheParGoogle: true,
    statut: "affiche",
    date: null,
    urlDoc: `${DOC}/article`,
    note: "Sous-type d'Article.",
    requis: [],
  },
  BreadcrumbList: {
    type: "BreadcrumbList",
    afficheParGoogle: true,
    statut: "affiche",
    date: null,
    urlDoc: `${DOC}/breadcrumb`,
    note: "Au moins deux éléments, avec position et nom.",
    requis: ["itemListElement"],
  },
  JobPosting: {
    type: TYPE_JOB_POSTING,
    afficheParGoogle: true,
    statut: "affiche",
    date: null,
    urlDoc: `${DOC}/job-posting`,
    note: "Lieu (jobLocation) requis, sauf poste 100 % à distance (jobLocationType = TELECOMMUTE).",
    requis: ["title", "description", "datePosted", "hiringOrganization"],
  },
  Organization: {
    type: "Organization",
    afficheParGoogle: true,
    statut: "affiche",
    date: null,
    urlDoc: `${DOC}/organization`,
    note: "Aucune propriété requise.",
    requis: [],
  },
  Product: {
    type: "Product",
    afficheParGoogle: true,
    statut: "affiche",
    date: null,
    urlDoc: `${DOC}/product-snippet`,
    note: "name requis, plus offers, review ou aggregateRating.",
    requis: ["name"],
  },
  Course: {
    type: "Course",
    afficheParGoogle: true,
    statut: "affiche",
    date: null,
    urlDoc: `${DOC}/course`,
    note: "name et description requis.",
    requis: ["name", "description"],
  },
  VideoObject: {
    type: "VideoObject",
    afficheParGoogle: true,
    statut: "affiche",
    date: null,
    urlDoc: `${DOC}/video`,
    note: "name, thumbnailUrl et uploadDate requis.",
    requis: ["name", "thumbnailUrl", "uploadDate"],
  },
  Event: {
    type: "Event",
    afficheParGoogle: true,
    statut: "affiche",
    date: null,
    urlDoc: `${DOC}/event`,
    note: "name et startDate requis, plus un lieu.",
    requis: ["name", "startDate"],
  },
  Person: {
    type: "Person",
    afficheParGoogle: false,
    statut: "non_affiche",
    date: null,
    urlDoc: `${DOC}/profile-page`,
    note: "Pas de résultat enrichi propre ; sert l'entité auteur.",
    requis: ["name"],
  },
  ProfilePage: {
    type: "ProfilePage",
    afficheParGoogle: false,
    statut: "non_affiche",
    date: null,
    urlDoc: `${DOC}/profile-page`,
    note: "Pour les pages de profil d'auteur ou de contributeur.",
    requis: ["mainEntity"],
  },
  WebPage: {
    type: "WebPage",
    afficheParGoogle: false,
    statut: "non_affiche",
    date: null,
    urlDoc: "https://schema.org/WebPage",
    note: "Type de contexte, sans résultat enrichi.",
    requis: [],
  },
  WebSite: {
    type: "WebSite",
    afficheParGoogle: true,
    statut: "affiche",
    date: null,
    urlDoc: `${DOC}/website-name`,
    note: "Sert le nom du site ; la zone de recherche (sitelinks searchbox) a été retirée en 2024.",
    requis: [],
  },
  Service: {
    type: "Service",
    afficheParGoogle: false,
    statut: "non_affiche",
    date: null,
    urlDoc: "https://schema.org/Service",
    note: "Sans résultat enrichi.",
    requis: ["name"],
  },
  ItemList: {
    type: "ItemList",
    afficheParGoogle: false,
    statut: "non_affiche",
    date: null,
    urlDoc: `${DOC}/carousel`,
    note: "Carrousel réservé à certains types de contenus.",
    requis: [],
  },
  SpeakableSpecification: {
    type: "SpeakableSpecification",
    afficheParGoogle: false,
    statut: "restreint",
    date: null,
    urlDoc: `${DOC}/speakable`,
    note: "Bêta limitée aux États-Unis, en anglais, sur Google Home : sans effet pour un site français.",
    requis: [["cssSelector", "xpath"]],
  },
  SoftwareApplication: {
    type: "SoftwareApplication",
    afficheParGoogle: true,
    statut: "affiche",
    date: null,
    urlDoc: `${DOC}/software-app`,
    note: "Résultat enrichi : name, offers.price et une note ou un avis. Nos pages décrivent des outils tiers, sans prix ni note : inéligibles, volontairement.",
    requis: ["name", "offers", ["aggregateRating", "review"]],
    ineligibleVoulu: true,
  },
  Dataset: {
    type: "Dataset",
    afficheParGoogle: false,
    statut: "non_affiche",
    date: null,
    urlDoc: `${DOC}/dataset`,
    note: "Lu par Dataset Search, pas affiché dans la recherche web. Description de 50 à 5 000 caractères.",
    requis: ["name", "description"],
    longueurs: { description: [50, 5000] },
  },
  Review: {
    type: "Review",
    afficheParGoogle: true,
    statut: "affiche",
    date: null,
    urlDoc: `${DOC}/review-snippet`,
    note: "Pas d'étoiles pour les avis qu'une organisation recueille sur elle-même. Nom d'auteur de moins de 100 caractères.",
    requis: ["author", "itemReviewed", ["reviewRating", "datePublished"]],
  },
};

export function typeGoogle(type: string): TypeGoogle | undefined {
  return Object.prototype.hasOwnProperty.call(TYPES_GOOGLE, type) ? TYPES_GOOGLE[type] : undefined;
}
