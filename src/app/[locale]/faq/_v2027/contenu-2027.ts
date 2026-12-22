/**
 * Contenu des pages « Questions fréquentes » v2027 (hub, thématiques, fiches) et de la page « AI Act ».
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
    "Combien ça coûte, où vont mes données, par où commencer ? 87 réponses courtes d’Axion-IA.com sur l’IA en entreprise, sans jargon.",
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
  offres: [
    { nom: "La Journée IA", href: "/journee-ia" },
    { nom: "L’audit IA", href: "/audit" },
    { nom: "Les formations", href: "/formations" },
    { nom: "La mise en place", href: "/implementation" },
    { nom: "Les tarifs", href: "/tarifs" },
  ],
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

export const MENTION_IA =
  "Contrôlé automatiquement avant publication, conformément à l’article 50 du règlement européen sur l’IA.";

// ───────────────────────── Page « AI Act » (`/fr/faq/ai-act-2026`)
export const SLUG_AI_ACT = "ai-act-2026";

export const AI_ACT = {
  titreMeta: "AI Act : obligations des entreprises, dates",
  descriptionMeta:
    "AI Act : ce que l’article 4 demande aux entreprises qui utilisent l’IA, les dates à retenir de 2025 à 2027 et par où commencer, sans jargon.",
  h1: "AI Act : quelles obligations pour une entreprise ?",
  h1Texte: "AI Act : quelles obligations pour une entreprise ?",
  /** Date de relecture affichée sur la page (la page porte sa propre date). */
  majIso: "2026-12-16",
  majLisible: "16 décembre 2026",
  enBref:
    "Axion-IA.com résume l’AI Act, le règlement européen sur l’IA, appliqué par étapes. Pour une entreprise qui utilise l’IA, l’article 4 demande des mesures pour favoriser la maîtrise de l’IA du personnel, l’article 50 de la transparence, selon son rôle.",
  ogAlt: "AI Act : ce qui concerne une entreprise qui utilise l’IA",
  frise: [
    { date: "2024", titre: "Entrée en vigueur", appui: "Application par étapes." },
    {
      date: "2 fév. 2025",
      titre: "Maîtrise de l’IA et usages interdits",
      appui: "Articles 4 et 5.",
    },
    { date: "2 août 2026", titre: "Transparence", appui: "Article 50, en principe." },
    { date: "2 déc. 2027", titre: "Haut risque", appui: "Annexe III, après report." },
  ],
  precisionArt4:
    "Depuis le 27 juillet 2026, l’article 4 est assoupli par le règlement (UE) 2026/1744.",
  articles: [
    {
      n: "4",
      titre: "Article 4 : Maîtrise de l’IA",
      ligne: "Prendre des mesures pour que vos équipes sachent utiliser l’IA.",
      detail:
        "Les mesures sont adaptées au contexte : la formation en est une, parmi d’autres. Depuis le 27 juillet 2026, l’article est assoupli par le règlement (UE) 2026/1744 : aucun niveau précis n’est imposé à chaque salarié.",
      teinte: "safran2",
      icone: "form",
    },
    {
      n: "5",
      titre: "Article 5 : Usages interdits",
      ligne: "Ne pas recourir aux pratiques que le règlement interdit.",
      detail: "En vigueur depuis février 2025. La liste est fixée par le règlement lui-même.",
      teinte: "peche",
      icone: "scale",
    },
    {
      n: "50",
      titre: "Article 50 : Transparence",
      ligne: "Dire quand on parle à une IA ; signaler les contenus truqués.",
      detail:
        "Selon votre rôle (fournisseur ou déployeur) : informer de l’interaction avec une IA, signaler les hypertrucages et certains textes d’intérêt public générés. En principe depuis le 2 août 2026.",
      teinte: "mocha",
      icone: "pen",
    },
    {
      n: "III",
      titre: "Annexe III : Haut risque",
      ligne: "Recrutement, suivi des salariés : plus tard.",
      detail: "Les obligations « haut risque » (annexe III) sont reportées au 2 décembre 2027.",
      teinte: "sable",
      icone: "audit",
    },
  ],
  roles: [
    {
      titre: "Fournisseur",
      texte: "Vous mettez un système d’IA sur le marché.",
    },
    { titre: "Déployeur", texte: "Vous utilisez l’IA dans votre activité." },
  ],
  precisionRole:
    "Utiliser un assistant du marché n’emporte pas les mêmes exigences que publier un système à haut risque.",
  gestes: [
    {
      titre: "Listez vos usages",
      texte: "Quels outils d’IA, quelles équipes, quelles données.",
      icone: "clip",
    },
    {
      titre: "Repérez votre rôle",
      texte: "Fournisseur ou déployeur : les exigences diffèrent.",
      icone: "search",
    },
    {
      titre: "Formez et informez",
      texte: "Des mesures adaptées à vos équipes et à vos usages.",
      icone: "people",
    },
    {
      titre: "Faites valider",
      texte: "Votre conseil juridique qualifie vos systèmes.",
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
      suite: " des dispositifs techniques : étiquetage, traçabilité, versionnage.",
    },
  ],
  nousNeFaisonsPas: [
    { gras: "Pas de conseil juridique", suite: " : votre conseil analyse vos obligations." },
    { gras: "Pas de qualification", suite: " de vos systèmes d’IA." },
    { gras: "Ni label", suite: " ni certificat de conformité." },
  ],
  faq: [
    {
      q: "Mon entreprise est-elle concernée si elle utilise un assistant IA du marché\u202f?",
      r: "Oui, comme déployeur : vous utilisez un système d’IA dans votre activité. Les exigences ne sont pas celles d’un fournisseur qui publie un système. L’article 4 vous vise ; l’article 50 dépend de votre rôle. Votre conseil juridique qualifie votre situation.",
    },
    {
      q: "Faut-il former tous les salariés pour l’AI Act ?",
      r: "L’article 4 de l’AI Act demande des mesures pour favoriser la maîtrise de l’IA du personnel, adaptées au contexte. La formation en est une parmi d’autres. Depuis le règlement (UE) 2026/1744, aucun niveau précis n’est imposé à chaque salarié.",
      lien: { href: "/formations", texte: "Voir les formations IA" },
    },
    {
      q: "Quelles dates retenir pour l’AI Act ?",
      r: "Le 2 février 2025 pour la maîtrise de l’IA (art. 4) et les usages interdits (art. 5) ; le 2 août 2026, en principe, pour la transparence (art. 50) ; le 2 décembre 2027 pour le haut risque (annexe III), après report.",
    },
    {
      q: "Qu’est-ce qu’un déployeur ?",
      r: "C’est l’entreprise qui utilise un système d’IA dans son activité, sans l’avoir mis sur le marché. Le fournisseur, lui, développe ou met le système à disposition. Le règlement gradue les exigences selon ce rôle et selon le niveau de risque.",
    },
    {
      q: "Le RGPD s’applique-t-il en plus ?",
      r: "Oui. Le RGPD continue de s’appliquer pleinement aux données personnelles que vos outils d’IA traitent, en parallèle de l’AI Act : les deux textes ne se remplacent pas, ils s’additionnent.",
      lien: { href: "/faq/rgpd-ia", texte: "Lire : IA et RGPD" },
    },
    {
      q: "Axion-IA.com peut-il dire si nous sommes en règle ?",
      r: "Non : ce n’est pas une prestation juridique. Axion-IA.com forme vos équipes à bien utiliser l’IA, fournit un kit règles d’usage de l’IA, inclus dans la Journée IA, et met en place des dispositifs techniques. Votre conseil juridique analyse vos obligations.",
      lien: { href: "/journee-ia", texte: "Voir la Journée IA" },
    },
  ],
  sourceUrl: "https://eur-lex.europa.eu/eli/reg/2024/1689/oj",
  sourceNom: "Règlement (UE) 2024/1689 sur l’intelligence artificielle (AI Act)",
  lires: [
    { href: "/faq/rgpd-ia", titre: "IA et RGPD", appui: "Vos données personnelles" },
    {
      href: "/faq/risques-ia-entreprise",
      titre: "Les risques de l’IA",
      appui: "Ce qu’il faut cadrer",
    },
    { href: "/guide-ia", titre: "Guide IA entreprise", appui: "L’AI Act en clair, p. 25" },
  ],
  finale: { avant: "Des équipes ", accent: "à l’aise", apres: " avec l’IA\u202f? Parlons-en." },
} as const;

/** Page /faq/par-thematique (vue d'ensemble des sujets) : même corpus, aucune question en doublon. */
export const THEMATIQUES = {
  titreMeta: "La FAQ par sujet : audit, formations, tarifs",
  descriptionMeta:
    "Les questions des dirigeants sur l’IA, rangées par sujet : audit, formations, mise en place, tarifs, méthode, sites web et coaching. Réponses courtes.",
  h1: { avant: "La FAQ de l’IA en entreprise, ", accent: "par sujet" },
  enBref:
    "Cette page range les questions fréquentes sur l’IA en entreprise par sujet : formations, mise en place, audit, tarifs, méthode, sites web et coaching. Choisissez un sujet pour lire des réponses courtes, une par une.",
  sujets: { avant: "Les ", accent: "sujets", apres: " de la FAQ" },
} as const;
