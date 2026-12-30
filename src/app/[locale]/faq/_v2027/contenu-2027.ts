/**
 * Contenu des pages « Questions fréquentes » v2027 (hub, thématiques, fiches) et de la page « Former vos équipes ».
 * Source : maquettes du 16/12/2026 (dépôt des plans, 24-faq et 26-aiact-guide-simulateur) ; corpus : `contenu-faq-2027.ts`.
 * Aucun prix, aucune durée du premier échange : le prix de la Journée IA est lu de `pricing.ts` (jeton `{journee-ia}`).
 */
import { JOURNEE_IA_TIER, formatTierPrice } from "@/content/pricing";

export const CHEMIN_FAQ = "/faq";
export const DATE_MAJ_ISO = "2026-12-19";
export const DATE_MAJ_LISIBLE = "19 décembre 2026";

/** Remplace les jetons de prix du corpus par la valeur lue de `pricing.ts` (jamais un montant tapé). */
export function resoudre(texte: string): string {
  return texte.replaceAll("{journee-ia}", formatTierPrice(JOURNEE_IA_TIER, "fr"));
}

/**
 * Typographie française des maquettes : espace insécable avant « ? ! : ; » € % », après « « », dans les nombres
 * (1 490 €), devant une unité (15 personnes) et après « art. » « p. » « n° ». Le JSON-LD garde le texte brut.
 */
export const typo = (t: string): string =>
  t
    .replace(/ ([?!:;»€%])/g, "\u00a0$1")
    .replace(/« /g, "«\u00a0")
    .replace(/(\d)[\u202f ](?=\d{3}\b)/g, "$1\u00a0")
    .replace(
      /(\d) (h|j|jours?|ans?|salariés|pages?|outils|heures?|questions?|mois|€|%)(?![\wÀ-ÿ])/g,
      "$1\u00a0$2",
    )
    .replace(/\b(art\.|p\.|n°) (?=\d)/g, "$1\u00a0");

// ───────────────────────── Hub `/fr/faq`
export const HUB = {
  titreMeta: "Questions fréquentes sur l’IA en entreprise",
  descriptionMeta:
    "Combien ça coûte, où vont mes données, par où commencer ? 87 réponses courtes d’Axion-IA.com sur l’IA en entreprise, rangées par sujet, sans jargon.",
  h1: "Questions fréquentes sur l’IA en entreprise",
  h1Accent: { avant: "Questions fréquentes sur l’IA en ", accent: "entreprise" },
  enBref:
    "Axion-IA.com répond aux questions fréquentes des dirigeants sur l’IA : coût, données, mise en place, formation. Choisissez un sujet ou cherchez votre question ; chaque réponse est courte et claire.",
  sujets: { accent: "sujet", avant: "Choisissez votre ", apres: "" },
  demarrer: { avant: "Trois questions pour ", accent: "démarrer" },
  toutes: { avant: "Toutes les ", accent: "questions" },
  /** Texte de carte propre au hub (la Journée IA est la seule offre au prix affiché ; jeton résolu depuis `pricing.ts`). */
  departTexte: {
    "tarifs-publics-transparents":
      "Sur devis, prestation par prestation. Seule la Journée IA a un prix affiché : {journee-ia}.",
  } as Record<string, string>,
  /** Les trois questions de départ (identifiants du corpus). */
  depart: ["comment-commencer", "tarifs-publics-transparents", "securite-donnees-ia"],
  /** Les cinq offres, dans l'ordre. Les automatisations n'ont pas de page à leur nom : leur page est l'index par fonction. */
  offres: [
    { nom: "La Journée IA", href: "/journee-ia" },
    { nom: "L’audit IA approfondi", href: "/audit" },
    { nom: "Les formations IA", href: "/formations" },
    { nom: "Les automatisations", href: "/implementation/par-fonction" },
    { nom: "La mise en place", href: "/implementation" },
  ],
  /** Lien discret sous la liste : la page des tarifs n'est pas une offre. */
  tarifs: { nom: "Voir les tarifs", href: "/tarifs" },
} as const;

/** Teinte de chaque thème : jetons de la charte (jamais d'hex, jamais de menthe). */
export const TEINTE_THEME: Record<string, string> = {
  general: "safran",
  interventions: "peche",
  implementation: "mocha",
  audit: "brique",
  pricing: "sable",
  process: "encre",
  "sites-web": "jaune",
  "un-a-un": "prune",
};

export const MENTION_IA = "Contrôlé automatiquement avant publication.";

// ───────────────────────── Page « Former vos équipes » (`/fr/faq/ai-act-2026` : l'adresse ne change pas)
export const SLUG_AI_ACT = "ai-act-2026";

export const AI_ACT = {
  titreMeta: "Former vos équipes à bien utiliser l’IA",
  descriptionMeta:
    "Nous formons vos équipes à bien utiliser l’IA, dans vos locaux, sur leurs propres tâches. Formation jusqu’à 15 personnes, une attestation par personne.",
  h1: "Former vos équipes à bien utiliser l’IA",
  h1Texte: "Former vos équipes à bien utiliser l’IA",
  /** Date de relecture affichée sur la page (la page porte sa propre date). */
  majIso: "2026-12-22",
  majLisible: "22 décembre 2026",
  enBref:
    "Nous formons vos équipes à bien utiliser l’IA. L’objectif : plus d’activité avec la même équipe. Axion-IA.com vient dans vos locaux, partout en France, et chacun travaille sur ses propres tâches.",
  ogAlt: "Former vos équipes à bien utiliser l’IA, avec Axion-IA.com",
  filAriane: "Former vos équipes",
  frise: [
    {
      date: "Matin",
      titre: "L’audit de vos tâches",
      appui:
        "Nous faisons le point avec vous et vos responsables de service, puis nous allons voir là où il y a le plus à gagner.",
    },
    { date: "Après-midi", titre: "La formation", appui: "Jusqu’à 15 personnes." },
    { date: "Soir", titre: "Le point avec vous", appui: "Vos priorités, classées." },
    { date: "Ensuite", titre: "Votre rapport", appui: "En heures et en euros." },
  ],
  precisionFrise:
    "Au-delà de 15 personnes, ou pour d’autres équipes : des formations IA en entreprise, sur devis écrit, après un échange.",
  acquis: [
    {
      n: "1",
      titre: "Sur leurs propres tâches",
      ligne: "Chacun travaille sur ses tâches, avec vos outils habituels.",
      detail: "Des formations concrètes, pas seulement des diapositives.",
      teinte: "safran2",
      icone: "form",
    },
    {
      n: "2",
      titre: "Des règles écrites",
      ligne: "Un kit règles d’usage de l’IA, commun à toute l’équipe.",
      detail: "Il est inclus dans la Journée IA.",
      teinte: "peche",
      icone: "scale",
    },
    {
      n: "3",
      titre: "Une attestation par personne",
      ligne: "Chaque personne formée reçoit la sienne.",
      detail: "Formation de la Journée IA : jusqu’à 15 personnes.",
      teinte: "mocha",
      icone: "pen",
    },
    {
      n: "4",
      titre: "Vous gardez la main",
      ligne: "Rien ne part sans votre accord.",
      detail: "Vous fixez avec nous ce que l’on confie à l’IA.",
      teinte: "sable",
      icone: "audit",
    },
  ],
  roles: [
    { titre: "Le dirigeant", texte: "Vous fixez ce que l’on confie à l’IA." },
    { titre: "Les équipes", texte: "Chacun apprend sur ses propres tâches." },
  ],
  precisionRole:
    "Au-delà de 15 personnes, la formation se fait par site, par service ou par équipe, sur devis.",
  gestes: [
    {
      titre: "Listez vos usages",
      texte: "Quels outils d’IA, quelles équipes, quelles données.",
      icone: "clip",
    },
    {
      titre: "Choisissez les tâches",
      texte: "Celles qui prennent le plus de temps.",
      icone: "search",
    },
    {
      titre: "Formez vos équipes",
      texte: "Sur leurs tâches, avec vos outils.",
      icone: "people",
    },
    {
      titre: "Posez des règles",
      texte: "Écrites, communes à toute l’équipe.",
      icone: "contract",
    },
  ],
  nousFaisons: [
    {
      gras: "Former vos équipes",
      suite: " à l’IA, jusqu’à 15 personnes, une attestation chacune.",
    },
    {
      gras: "Poser des règles d’usage",
      suite: " : un kit règles d’usage de l’IA est inclus dans la Journée IA.",
    },
    {
      gras: "Mettre en place",
      suite: " l’IA dans vos outils, sur devis écrit, après un échange.",
    },
  ],
  nousNeFaisonsPas: [
    { gras: "Pas de conseil juridique", suite: " : votre conseil analyse vos obligations." },
    { gras: "Pas seulement des diapositives", suite: " : des formations concrètes." },
    { gras: "Pas de jargon", suite: " : des mots de tous les jours." },
  ],
  faq: [
    {
      q: "Formez-vous nos équipes à l’IA ?",
      r: "Oui. Nous formons vos équipes à bien utiliser l’IA. La Journée IA comprend la formation de vos équipes l’après-midi, jusqu’à 15 personnes, avec une attestation par personne. Des formations IA en entreprise existent aussi, sur devis écrit, après un échange.",
      lien: { href: "/formations", texte: "Voir les formations IA" },
    },
    {
      q: "Combien de personnes pouvez-vous former ?",
      r: "La formation de l’après-midi de la Journée IA accueille, du dirigeant aux collaborateurs, jusqu’à 15 personnes. Au-delà, ou pour d’autres équipes : des formations IA en entreprise, sur devis écrit, après un échange.",
    },
    {
      q: "Où se passe la formation ?",
      r: "Chez vous, dans vos locaux, partout en France, avec vos outils habituels. Les personnes formées travaillent sur leurs propres tâches.",
    },
    {
      q: "Que reçoit chaque personne formée ?",
      r: "Une attestation par personne. Votre entreprise reçoit aussi un kit règles d’usage de l’IA, inclus dans la Journée IA : des règles écrites, communes à toute l’équipe.",
    },
    {
      q: "Le RGPD s’applique-t-il aux outils d’IA ?",
      r: "Oui. Le RGPD s’applique pleinement aux données personnelles que vos outils d’IA traitent.",
      lien: { href: "/faq/rgpd-ia", texte: "Lire : IA et RGPD" },
    },
    {
      q: "Axion-IA.com donne-t-il un avis juridique ?",
      r: "Non : ce n’est pas une prestation juridique. Axion-IA.com forme vos équipes à bien utiliser l’IA, fournit un kit règles d’usage de l’IA, inclus dans la Journée IA, et met en place l’IA dans vos outils. Votre conseil juridique analyse vos obligations.",
      lien: { href: "/journee-ia", texte: "Voir la Journée IA" },
    },
  ],
  lires: [
    { href: "/faq/rgpd-ia", titre: "IA et RGPD", appui: "Vos données personnelles" },
    {
      href: "/faq/risques-ia-entreprise",
      titre: "Les risques de l’IA",
      appui: "Ce qu’il faut cadrer",
    },
    { href: "/guide-ia", titre: "Guide IA entreprise", appui: "Le registre des usages" },
  ],
  finale: { avant: "Des équipes ", accent: "à l’aise", apres: " avec l’IA\u202f? Parlons-en." },
} as const;

/** Page /faq/par-thematique (vue d'ensemble des sujets) : même corpus, aucune question en doublon. */
export const THEMATIQUES = {
  titreMeta: "FAQ IA par sujet : audit, formations, tarifs",
  descriptionMeta:
    "Les questions des dirigeants sur l’IA, rangées par sujet : audit, formations, mise en place, tarifs, méthode, sites web et coaching. Réponses courtes.",
  h1: { avant: "La FAQ de l’IA en entreprise, ", accent: "par sujet" },
  enBref:
    "Cette page range les questions fréquentes sur l’IA en entreprise par sujet : formations, mise en place, audit, tarifs, méthode, sites web et coaching. Choisissez un sujet pour lire des réponses courtes, une par une.",
  sujets: { avant: "Les ", accent: "sujets", apres: " de la FAQ" },
} as const;
