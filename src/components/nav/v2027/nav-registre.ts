/**
 * REGISTRE DE NAVIGATION UNIQUE : en-tête, menu téléphone et pied de page lisent CETTE liste.
 *
 * Source : `refonte-2027/90-plan/REGISTRE-NAVIGATION.md` (dépôt privé des plans, 09/12/2026),
 * maquettes header et footer v5 validées par Williams le 09/12/2026. Les libellés suivent le Guide de
 * conviction (aucun mot technique dans un titre de menu) ; une seule réponse par lien, partout.
 *
 * Règles de ce fichier :
 *  - AUCUN prix ici. Le seul montant de la navigation est celui de la Journée IA, lu dans `pricing.ts`
 *    par `Header.tsx` et `Footer.tsx` (jamais écrit en dur).
 *  - Les `href` des services viennent de `prestations-nav.ts` (donc du SSOT `services.ts`) : une
 *    route renommée là-bas suit ici sans retouche.
 *  - Les interrupteurs (`avis`, `cas`) ne sont PAS décidés ici : le composant qui rend la liste les lit
 *    (`avisPublies()`, `CAS_CONCRETS_AFFICHES || casConcretsAllumes()`) et retire l'entrée quand ils sont éteints.
 *  - Les liens vers des pages « à créer » portent un `repli` : tant que la page n'existe pas, le lien
 *    pointe vers le repli (ex. « Plan du site » → `/sitemap-index.xml`).
 *  - Qualiopi : volontairement ABSENT (Guide de conviction, ligne rouge 12). CodeTrendy : supprimé.
 */
import { PREMIER_CONTACT } from "@/content/offre";
import { ROUTES } from "@/lib/routes";
import { LIGNE_INFO_AXION_EN_LIEN, LIGNE_INFO_AXION_LIEN } from "@/lib/marque/slogan";
import { PRESTATIONS_NAV } from "../prestations-nav";

export type IconeNav =
  | "audit"
  | "form"
  | "auto"
  | "cog"
  | "talk"
  | "web"
  | "book"
  | "calc"
  | "grid"
  | "help"
  | "scale"
  | "pen"
  | "abc";

/** Famille de couleur d'un groupe : même repère dans le menu téléphone et dans le pied. */
export type FamilleNav =
  "prestations" | "ressources" | "tarifs" | "apropos" | "rejoindre" | "publics";

export interface LienNav {
  id: string;
  /** Chemin SANS préfixe de langue (le `Link` de next-intl l'ajoute), sauf `horsRoutage`. */
  href: string;
  fr: string;
  en: string;
  descFr?: string;
  descEn?: string;
  /** Description courte du menu téléphone. */
  descCourteFr?: string;
  descCourteEn?: string;
  icone?: IconeNav;
  /** Page servie en français seulement : le lien n'est pas rendu en anglais. */
  frSeulement?: boolean;
  /** `rel="nofollow"` (espaces connectés, cibles `noindex`). */
  nofollow?: boolean;
  /** Hors du routage localisé de next-intl (`/apporteur/*`) : `next/link` brut, jamais de préfixe. */
  horsRoutage?: boolean;
  /** Page « à créer » : tant qu'elle n'existe pas, le lien mène ici. */
  repli?: string;
  /** Interrupteur qui décide de l'affichage (lu par le composant, pas ici). */
  interrupteur?: "avis" | "cas" | "catalogue";
  /** Libellé long : occupe toute la largeur d'une carte du pied sur téléphone. */
  long?: boolean;
  /** Libellé accessible complet quand il diffère du texte visible. */
  ariaFr?: string;
  ariaEn?: string;
}

const hrefService = (id: string): string => {
  const e = PRESTATIONS_NAV.find((p) => p.id === id);
  if (!e) throw new Error(`Service inconnu dans le registre de navigation : ${id}`);
  return e.href;
};

/** Nom d'usage de la marque dans la navigation (charte : « Axion-IA.com »). */
export const NOM_MARQUE = "Axion-IA.com";

export const JOURNEE_IA: LienNav = {
  id: "journee",
  href: "/journee-ia",
  fr: "La Journée IA",
  en: "The AI Day",
};

/** Les prestations du menu, dans l'ordre de la maquette (la Journée IA est à part : carte vedette). */
export const PRESTATIONS: readonly LienNav[] = [
  {
    id: "audit",
    href: hrefService("audit"),
    fr: "Audit IA",
    en: "AI audit",
    descFr: "Où votre entreprise gagne de la marge et du temps.",
    descEn: "Where you lose time, task by task.",
    descCourteFr: "Où gagner de la marge et du temps.",
    descCourteEn: "Where you lose time.",
    icone: "audit",
  },
  {
    id: "formations",
    href: hrefService("formations"),
    fr: "Formations IA",
    en: "AI training",
    descFr: "Vos équipes formées sur leurs propres dossiers.",
    descEn: "Your teams trained on their real files.",
    descCourteFr: "Vos équipes, sur leurs propres dossiers.",
    descCourteEn: "Your teams, on their real files.",
    icone: "form",
  },
  {
    id: "auto",
    href: "/implementation/par-fonction",
    fr: "Automatisations",
    en: "Automations",
    descFr: "Vos tâches répétitives faites par l’IA, fonction par fonction.",
    descEn: "Your repetitive tasks done by AI, function by function.",
    descCourteFr: "Vos tâches répétitives, faites par l’IA.",
    descCourteEn: "Your repetitive tasks, done by AI.",
    icone: "auto",
  },
  {
    id: "impl",
    href: hrefService("implementation"),
    fr: "Mise en place de l’IA",
    en: "Setting up AI",
    descFr: "L’IA branchée sur vos tâches de tous les jours.",
    descEn: "AI plugged into your everyday tasks.",
    descCourteFr: "L’IA branchée sur vos tâches.",
    descCourteEn: "AI plugged into your tasks.",
    icone: "cog",
  },
];

export const TARIFS: LienNav = { id: "tarifs", href: "/tarifs", fr: "Tarifs", en: "Pricing" };
export const A_PROPOS: LienNav = {
  id: "apropos",
  href: "/a-propos",
  fr: "À propos",
  en: "About",
};

export const AI_ACT: LienNav = {
  id: "aiact",
  href: "/faq/ai-act-2026",
  fr: "AI Act : former vos équipes (article 4)",
  en: "AI Act: training your teams (article 4)",
  descFr: "Ce que le règlement demande, en clair.",
  descEn: "What the regulation asks, in plain words.",
  icone: "scale",
  long: true,
};

/**
 * Hub des cas concrets : même entrée dans le menu « Ressources » et dans le pied, sous interrupteur.
 * Le hub 2027 n'existe qu'en français : en anglais, le lien partait vers une redirection.
 */
export const CAS_CONCRETS: LienNav = {
  id: "cas",
  href: "/cas-concrets",
  fr: "Cas concrets",
  en: "Case studies",
  descFr: "Des exemples types, tâche par tâche.",
  descEn: "Typical examples, task by task.",
  icone: "form",
  frSeulement: true,
  interrupteur: "cas",
};

/**
 * Coaching et sites web : pages en ligne, mais PAS des offres (cinq offres seulement). Rangés en fin de « Ressources »
 * (menu et pied), jamais dans « Prestations ».
 */
export const COACHING: LienNav = {
  id: "coach",
  href: hrefService("unAUn"),
  fr: "Coaching IA",
  en: "AI coaching",
  descFr: "Un expert, en tête-à-tête, pour un dirigeant.",
  descEn: "An expert, one to one, for a manager.",
  descCourteFr: "Un expert, en tête-à-tête.",
  descCourteEn: "An expert, one to one.",
  icone: "talk",
};
export const SITES_WEB: LienNav = {
  id: "sites",
  href: hrefService("sitesWeb"),
  fr: "Sites web IA",
  en: "AI websites",
  descFr: "Votre site répond à vos clients, même le soir.",
  descEn: "Your website answers your clients, even at night.",
  descCourteFr: "Votre site répond, même le soir.",
  descCourteEn: "Your site answers, even at night.",
  icone: "web",
};

/**
 * Les ressources (menu « Ressources » de l'en-tête ; 7 entrées, « Cas concrets » sous interrupteur, coaching, sites web, puis
 * « Toutes les ressources »). À passer par `filtrer` avant tout rendu.
 */
export const RESSOURCES_MENU: readonly LienNav[] = [
  {
    id: "guide",
    href: "/guide-ia",
    fr: "Guide IA entreprise",
    en: "Enterprise AI guide",
    descFr: "Par où commencer, étape par étape.",
    descEn: "Where to start, step by step.",
    icone: "book",
  },
  {
    id: "roi",
    href: "/roi",
    fr: "Simulateur de gains",
    en: "Savings simulator",
    descFr: "Le temps que vous pourriez récupérer.",
    descEn: "The time you could win back.",
    icone: "calc",
  },
  {
    id: "secteurs",
    href: "/secteurs",
    fr: "L’IA par secteur",
    en: "AI by sector",
    descFr: "Ce qu’elle change dans votre métier.",
    descEn: "What it changes in your trade.",
    icone: "grid",
  },
  {
    id: "faq",
    href: "/faq",
    fr: "Questions fréquentes",
    en: "FAQ",
    descFr: "Les réponses courtes des dirigeants.",
    descEn: "Short answers for business owners.",
    icone: "help",
  },
  AI_ACT,
  {
    id: "blog",
    href: "/blog",
    fr: "Blog",
    en: "Blog",
    descFr: "Exemples et conseils.",
    descEn: "Examples and advice.",
    icone: "pen",
  },
  {
    id: "gloss",
    href: "/glossaire",
    fr: "Glossaire",
    en: "Glossary",
    descFr: "Les mots de l’IA, simplement.",
    descEn: "The words of AI, simply.",
    icone: "abc",
  },
  CAS_CONCRETS,
  COACHING,
  SITES_WEB,
];

export const TOUTES_RESSOURCES: LienNav = {
  id: "allres",
  href: "/ressources",
  fr: "Toutes les ressources",
  en: "All resources",
  long: true,
};

export const RECHERCHE: LienNav = {
  id: "search",
  href: "/recherche",
  fr: "Rechercher sur le site",
  en: "Search the site",
};

/** « Nous écrire » : l'en-tête mesure `?depuis=entete-ecrire`, le pied garde `/contact`. */
export const ECRIRE_ENTETE_QUERY = { depuis: "entete-ecrire" } as const;
export const ECRIRE_PIED: LienNav = {
  id: "ecrire",
  href: "/contact",
  fr: "Nous écrire",
  en: "Email us",
};

export const RDV: LienNav = {
  id: "rdv",
  href: "/appel",
  fr: "Réserver un appel",
  en: "Book a call",
  ariaFr: "Réserver un appel : un échange gratuit, en visio ou par téléphone",
  ariaEn: "Book a call: a free conversation, by video or phone",
};
/** Forme courte, sous 360 px seulement. */
export const RDV_COURT = { fr: "Réserver", en: "Book" } as const;

const majuscule = (t: string) => `${t.charAt(0).toUpperCase()}${t.slice(1)}`;
/** Micro-ligne d'appel : le texte FR vient de `PREMIER_CONTACT` (SSOT, jamais « Diagnostic IA »). */
export const MICRO_DIAGNOSTIC = {
  fr: majuscule(PREMIER_CONTACT),
  en: "A free conversation, by video or phone, no commitment",
} as const;

// ── Pied de page ───────────────────────────────────────────────────────────────

export interface GroupePied {
  id: string;
  fr: string;
  en: string;
  famille: Exclude<FamilleNav, "tarifs">;
  liens: readonly LienNav[];
}

const PIED_PRESTATIONS: readonly LienNav[] = [JOURNEE_IA, ...PRESTATIONS, TARIFS];

export const RESSOURCES_PIED: readonly LienNav[] = [
  // Ordre de la maquette : Guide, Simulateur, Secteurs, FAQ, AI Act, Blog, Glossaire, Comparatifs,
  // Observatoire, [Cas concrets sous interrupteur], Coaching, Sites web, Toutes les ressources.
  ...RESSOURCES_MENU.slice(0, 4),
  AI_ACT,
  RESSOURCES_MENU.find((l) => l.id === "blog")!,
  RESSOURCES_MENU.find((l) => l.id === "gloss")!,
  { id: "compar", href: "/comparaisons", fr: "Comparatifs", en: "Comparisons" },
  { id: "obs", href: ROUTES.barometre, fr: "Observatoire IA", en: "AI Observatory" },
  CAS_CONCRETS,
  COACHING,
  SITES_WEB,
  {
    id: "catalogue",
    href: "/catalogue",
    fr: "Catalogue 2027",
    en: "2027 catalogue",
    frSeulement: true,
    interrupteur: "catalogue",
  },
  { ...TOUTES_RESSOURCES },
];

export const QUI_SOMMES_NOUS: readonly LienNav[] = [
  A_PROPOS,
  {
    id: "williams",
    href: "/equipe/williams",
    fr: "Williams Jullin, fondateur",
    en: "Williams Jullin, founder",
    frSeulement: true,
    long: true,
  },
  { id: "methodo", href: "/methodologie", fr: "Méthodologie", en: "Methodology" },
  { id: "avis", href: "/avis", fr: "Avis clients", en: "Client reviews", interrupteur: "avis" },
  { id: "presse", href: "/presse", fr: "Presse", en: "Press" },
  {
    id: "charte",
    href: "/charte-editoriale",
    fr: "Charte éditoriale",
    en: "Editorial policy",
  },
  { id: "transp", href: "/transparence", fr: "Transparence IA", en: "AI transparency" },
  { id: "corr", href: "/corrections", fr: "Corrections", en: "Corrections" },
  // TODO (décision du dirigeant, 16/12/2026) : ajouter ici « Ils parlent de nous » (/fr/ils-parlent-de-nous)
  // dès que la route existe (absente de `src/app` et de `routes.ts` à ce jour : pas de lien mort).
];

export const NOUS_REJOINDRE: readonly LienNav[] = [
  {
    id: "apporteur",
    href: "/devenir-commercial-ia",
    fr: "Devenir collaborateur Axion-IA.com",
    en: "Become an Axion-IA.com partner",
    long: true,
  },
  { id: "emploi", href: "/carrieres", fr: "Nos offres d’emploi", en: "Our job openings" },
  {
    id: "esp_form",
    href: "/espace-formateur/connexion",
    fr: "Espace formateur",
    en: "Trainer area",
    ariaFr: "Espace formateur (connexion)",
    ariaEn: "Trainer area (sign in)",
    nofollow: true,
  },
  {
    id: "esp_app",
    href: "/apporteur/dossier/retrouver",
    fr: "Espace collaborateur",
    en: "Partner area",
    ariaFr: "Espace collaborateur, connexion",
    frSeulement: true,
    nofollow: true,
    horsRoutage: true,
  },
];

/** « Pour qui » : une page par public, servie en français seulement (groupe absent en anglais). */
export const POUR_QUI: readonly LienNav[] = [
  { id: "pour-tpe", href: "/pour/tpe", fr: "TPE", en: "Very small businesses" },
  { id: "pour-pme", href: "/pour/pme", fr: "PME", en: "SMEs" },
  { id: "pour-associations", href: "/pour/associations", fr: "Associations", en: "Nonprofits" },
  {
    id: "pour-administrations",
    href: "/pour/administrations",
    fr: "Administrations",
    en: "Public bodies",
  },
  {
    id: "pour-federations",
    href: "/pour/federations",
    fr: "Fédérations et chambres",
    en: "Federations and chambers",
    long: true,
  },
].map((l) => ({ ...l, frSeulement: true }));

export const GROUPES_PIED: readonly GroupePied[] = [
  {
    id: "prestations",
    fr: "Prestations",
    en: "Services",
    famille: "prestations",
    liens: PIED_PRESTATIONS,
  },
  {
    id: "ressources",
    fr: "Ressources",
    en: "Resources",
    famille: "ressources",
    liens: RESSOURCES_PIED,
  },
  { id: "qui", fr: "Qui sommes-nous", en: "About us", famille: "apropos", liens: QUI_SOMMES_NOUS },
  {
    id: "rejoindre",
    fr: "Nous rejoindre",
    en: "Join us",
    famille: "rejoindre",
    liens: NOUS_REJOINDRE,
  },
  { id: "publics", fr: "Pour qui", en: "Who we help", famille: "publics", liens: POUR_QUI },
];

export const LEGAL: readonly LienNav[] = [
  { id: "mentions", href: "/mentions-legales", fr: "Mentions légales", en: "Legal notice" },
  { id: "cgv", href: "/conditions-generales", fr: "CGV", en: "Terms" },
  { id: "conf", href: "/politique-confidentialite", fr: "Confidentialité", en: "Privacy" },
  // « Cookies » : UN SEUL lien, rendu par un bouton qui rouvre le panneau (repli : cette page).
  { id: "cookies", href: "/cookies", fr: "Cookies", en: "Cookies" },
  { id: "access", href: "/accessibilite", fr: "Accessibilité", en: "Accessibility" },
  { id: "recl", href: "/reclamations", fr: "Réclamations", en: "Complaints" },
  {
    id: "regl",
    href: "/reglement-interieur",
    fr: "Règlement intérieur",
    en: "Internal regulations",
  },
  { id: "sstr", href: "/sous-processeurs", fr: "Sous-traitants", en: "Subprocessors" },
  // Page HTML « Plan du site » : allumée (clé `plan-du-site` à « nouvelle »), plus de repli vers le plan XML.
  { id: "plan", href: "/plan-du-site", fr: "Plan du site", en: "Site map" },
];

export const REGIONS: LienNav = {
  id: "regions",
  href: "/implantations",
  fr: LIGNE_INFO_AXION_LIEN,
  en: LIGNE_INFO_AXION_EN_LIEN,
};
export const AIDE: LienNav = {
  id: "aide",
  href: "/centre-aide",
  fr: "Centre d’aide",
  en: "Help center",
};
export const EMAIL_CONTACT_REGISTRE_ID = "mail";
export const LINKEDIN_URL = "https://www.linkedin.com/company/axion-ia-france/";
export const FACEBOOK_URL = "https://www.facebook.com/axioniacom";

// ── Aides de lecture ───────────────────────────────────────────────────────────

export const libelle = (l: LienNav, isFr: boolean): string => (isFr ? l.fr : l.en);
export const description = (l: LienNav, isFr: boolean): string | undefined =>
  isFr ? l.descFr : l.descEn;
export const descriptionCourte = (l: LienNav, isFr: boolean): string | undefined =>
  isFr ? (l.descCourteFr ?? l.descFr) : (l.descCourteEn ?? l.descEn);
export const libelleAccessible = (l: LienNav, isFr: boolean): string | undefined =>
  isFr ? l.ariaFr : l.ariaEn;

/** Retire les entrées dont l'interrupteur est éteint et celles réservées au français en anglais. */
export function filtrer(
  liens: readonly LienNav[],
  opts: { isFr: boolean; avis: boolean; cas: boolean; catalogue?: boolean },
): LienNav[] {
  return liens.filter((l) => {
    if (l.frSeulement && !opts.isFr) return false;
    if (l.interrupteur === "avis" && !opts.avis) return false;
    if (l.interrupteur === "cas" && !opts.cas) return false;
    if (l.interrupteur === "catalogue" && opts.catalogue === false) return false;
    return true;
  });
}

/** Tous les liens du registre (sert au test « aucun lien mort »). */
export function tousLesLiens(): LienNav[] {
  return [
    JOURNEE_IA,
    ...PRESTATIONS,
    TARIFS,
    A_PROPOS,
    ...RESSOURCES_MENU,
    TOUTES_RESSOURCES,
    RECHERCHE,
    ECRIRE_PIED,
    RDV,
    ...GROUPES_PIED.flatMap((g) => g.liens),
    ...LEGAL,
    REGIONS,
    AIDE,
  ];
}
