/**
 * Consigne et contrôles des scripts d'enrichissement des fiches de la galerie
 * (`enrich-images.cjs`, `enrich-seeded-images.mts`). CJS sans dépendance : le conteneur de
 * production l'exécute depuis /tmp et ne peut pas importer le TypeScript du dépôt.
 *
 * La partie « COPIE » reproduit `src/server/image-bank/utils/forbidden-claims.ts` et
 * `production-mention.ts`. Toute modification se fait des deux côtés :
 * `src/server/image-bank/services/__tests__/regles-cjs-synchro.spec.ts` échoue sinon.
 */
"use strict";

// ─── COPIE (début) ───────────────────────────────────────────────────────────

/**
 * Montant en euros : « 490 € », « 1 490 € », « dès 490 euros », « 8 400 €/an »,
 * « €490 », « € 490 », « €8,400/year », « 8 k€ », « 8k€ ».
 */
const MONTANT_EUROS = [
  String.raw`\d(?:[\d\s  .,]*\d)?\s*(?:€|\beuros?\b|\bEUR\b)`,
  String.raw`€\s*\d`,
  String.raw`\d\s*k\s*€`,
].join("|");

const NOMBRES_EN_LETTRES = String.raw`(?:deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|vingt|trente|quarante|cinquante|cent|two|three|four|five|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)`;

const NB = String.raw`(?:\d+|${NOMBRES_EN_LETTRES})`;
const COLLAB = String.raw`collaborat(?:eur|rice|or)s?`;

/** « leader » n'est refusé que comme qualification (pas « leader de son équipe »). */
const LEADER = [
  String.raw`\b(?:le|la|les|the|un|une)\s+leaders?\b(?!\s+(?:d['’]\s*[ée]quipe|de\s+(?:son|sa|ses|leur|leurs|cette|l['’]\s*[ée]quipe)\b))`,
  String.raw`\bleaders?\s+(?:(?:du|des|de\s+la|de\s+l['’]|de|en|in|of\s+the|of)\s*)?(?:march[ée]|market|secteur|domaine|IA\b|AI\b|intelligence\s+artificielle|formation|fran[çc]ais|europ[ée]en|mondial)`,
  String.raw`\b(?:market|AI|industry|world)\s+leaders?\b`,
].join("|");

/**
 * Multiplicateur « x10 » / « 10x ». Les dimensions (« 3 x 4 ») et « x86 » / « x64 » sont exclues.
 * Il n'est refusé que s'il porte sur un résultat, ou s'il termine un segment de phrase.
 */
const FOIS = String.raw`(?:(?<![\w])(?<!\d\s)[x×]\s?(?!(?:86|64)(?!\d))\d+(?!\w)|(?<![\w])\d+\s?x(?!\w)(?!\s?\d))`;
const RESULTAT = String.raw`(?<![a-zà-ÿ])(?:productivit|CA\b|chiffre|r[ée]sultat|ventes|marge|croissance|plus\s+vite|plus\s+rapide|revenue|results?\b|sales\b|faster)`;
const MULTIPLICATEUR = [
  `${FOIS}(?=[^.!?;|]{0,30}?${RESULTAT})`,
  `${RESULTAT}[^.!?;|]{0,30}?${FOIS}`,
  `${FOIS}${String.raw`(?=\s*(?:$|[.,;:!?)\]|»"…]|[-–—]\s))`}`,
].join("|");

/**
 * « dès 490 » : refusé seulement quand le nombre est une somme (devise, HT/TTC, fin de segment ou
 * ponctuation). « dès 8h30 », « dès 10 salariés » ou « dès 1er janvier » restent acceptés.
 */
const DES_SOMME = String.raw`\bd[è]s\s+(?!(?:19|20)\d\d\b)\d+(?:[\s.,]\d{3})*(?:[.,]\d{1,2})?(?=\s*(?:€|(?:euros?|EUR|HT|TTC)\b|$|[.,;:!?)\]|»"…/\-–—](?!\d)))`;

/**
 * « 490 » seul (tarif disparu), avec ou sans devise : « dès 490 par mois ». Restent acceptés les
 * nombres qui le contiennent (« 1 490 », « 1490 », « 490 000 »), les numéros et les dimensions.
 */
const TARIF_DISPARU = String.raw`(?<![\w.,])(?<!\d[\s-])(?<![x×*]\s?)490(?:[.,]\d{1,2})?(?!\w|[.,]\d|[\s-]\d\d|\s*[x×*]\s*\d|\s*(?:px|pixels?|mm|cm|dpi|ko|kb|mo|km|kg)(?![a-z]))`;

/**
 * Promesses interdites, quel que soit le champ. Chaque motif vise la promesse, pas le mot nu
 * (« garantir la confidentialité », « une meilleure lisibilité », « deux collaborateurs autour
 * d'une table » restent acceptés).
 */
const AUTRES_PROMESSES = [
  // Garanti : seulement la promesse de résultat, de ROI, de gain, de satisfaction ou de remboursement.
  String.raw`\b(?:ROI|r[ée]sultats?|gains?|satisfaction|rembours\w*)\s+garanti\w*`,
  String.raw`\bgaranti(?:e|s|es)?\s+(?:de\s+|d')?(?:r[ée]sultat|ROI|gain|satisf)`,
  String.raw`\bgarant(?:ir|it|issons|issez|issent)\s+(?:le\s+|les\s+|un\s+|une\s+|des\s+|votre\s+|vos\s+|d')?(?:r[ée]sultats?|ROI|gains?|satisfaction|rentabilit[ée])`,
  String.raw`satisfait\s+ou\s+rembours`,
  String.raw`\bguaranteed\b`,
  String.raw`\bguarantees?\s+(?:the\s+|your\s+)?(?:results?|ROI|gains?|satisfaction|success)`,
  String.raw`\bmoney[\s-]?back\s+guarantee`,
  // Superlatifs, classements, leader.
  String.raw`\b(?:le|la|les)\s+meilleur(?:e|s|es)?\b`,
  String.raw`\bthe\s+best\b`,
  String.raw`\b(?:le|la|les)\s+plus\s+(?:performant|rapide|efficace|fiable|innovant|puissant|complet|s[ée]curis[ée]|avanc[ée]|r[ée]put[ée]|reconnu|populaire|[ée]conomique|intelligent)\w*`,
  String.raw`\bthe\s+most\s+(?:powerful|advanced|innovative|reliable|efficient|trusted|complete|popular)\b`,
  String.raw`\bnum[ée]ro\s+(?:un|1)\b`,
  String.raw`\bn\s*[°º]\s*1\b`,
  String.raw`\bnumber\s+(?:one|1)\b`,
  String.raw`\bno\.\s*1\b`,
  LEADER,
  // Nombre de consultants (jamais), ou d'effectif présenté comme une force de frappe.
  String.raw`\b${NB}\s+consultant(?:e)?s?\b`,
  String.raw`(?<![a-z])(?:[ée]quipe|team)\s+(?:de|of)\s+${NB}\s+(?:\w+\s+)?${COLLAB}\b`,
  String.raw`\b${NB}\s+${COLLAB}\s+(?:experts?|exp[ée]riment\w*|certifi\w*)`,
  // Frais de déplacement.
  String.raw`\bfrais\s+de\s+d[ée]placement\b`,
  String.raw`\btravel\s+fees?\b`,
  // Entité juridique : SAS française, jamais OÜ ni Estonie.
  String.raw`(?<![a-z])o\u00dc(?![a-z])`,
  String.raw`\bestonie\b`,
  String.raw`\bestonia\b`,
  // Chiffres promis : « +30 % de CA », « -40 % de charges », « x10 », « dès 490 ».
  String.raw`(?<![\w])[+\-−–]\s*\d+(?:[.,]\d+)?\s*%`,
  String.raw`\b\d+(?:[.,]\d+)?\s*%\s+(?:de|d')\s*(?:CA\b|chiffre|charges|marge|croissance|productivit|co[uû]ts?\b|ventes)`,
  MULTIPLICATEUR,
  DES_SOMME,
  TARIF_DISPARU,
].join("|");

const GRENOBLE = String.raw`\bgrenoble\b`;

/**
 * Contrôle strict, tous champs (alt, caption, description, metaTitle, metaDescription, aiSummary,
 * embedTitle, mots-clés…) : refuse tout montant en euros et toutes les promesses interdites.
 * Ne contrôle pas Grenoble (voir `forbiddenClaimsFor`).
 */
const FORBIDDEN_CLAIMS = new RegExp(`(?:${MONTANT_EUROS})|${AUTRES_PROMESSES}`, "i");

/** Même contrôle, qui refuse en plus « Grenoble » (toute fiche autre que celle de Grenoble). */
const FORBIDDEN_CLAIMS_HORS_GRENOBLE = new RegExp(
  `(?:${MONTANT_EUROS})|${AUTRES_PROMESSES}|${GRENOBLE}`,
  "i",
);

/** Contexte d'une image : slug de la fiche et/ou ville (géolocalisation). */

/** Segment « grenoble » du slug, hors « près de » / « autour de » (fiche d'une autre ville). */
const SLUG_GRENOBLE = /(?<!pres-de|autour-de|near|around)(?:^|-)grenoble(?![a-z])/i;

/** Vrai si le contexte est la fiche Grenoble (slug ou ville). */
function estFicheGrenoble(contexte) {
  if (!contexte) return false;
  return SLUG_GRENOBLE.test(contexte.slug ?? "") || /^\s*grenoble\b/i.test(contexte.ville ?? "");
}

/**
 * Regex de contrôle d'un champ. Aucun champ ne tolère de montant (la description non plus).
 * « Grenoble » est refusé partout sauf quand le contexte est la fiche Grenoble.
 */
function forbiddenClaimsFor(_champ, contexte) {
  return estFicheGrenoble(contexte) ? FORBIDDEN_CLAIMS : FORBIDDEN_CLAIMS_HORS_GRENOBLE;
}

/** Texte refusé avec un peu de contexte, pour le message d'erreur ou le journal ; sinon `null`. */
function extraitRefuse(regex, texte) {
  const trouve = regex.exec(texte);
  if (!trouve) return null;
  return texte.slice(Math.max(0, trouve.index - 20), trouve.index + trouve[0].length + 20).trim();
}

/** Mentions interdites du procédé de création d'une image (règle de fer de Will). */
const FORBIDDEN_PRODUCTION_MENTION =
  /\b(?:générée?s?|créée?s?|réalisée?s?)\s+(?:par|avec)\s+(?:l['’]\s*)?(?:IA|intelligence artificielle)\b|\bAI[-\s]generated\b|\bgenerated\s+(?:by|with)\s+(?:an?\s+)?AI\b|\bMidjourney\b|\bDALL[\s·-]E\b|\bStable\s+Diffusion\b|\bgpt-image\b/i;

// ─── COPIE (fin) ─────────────────────────────────────────────────────────────

const MODELE = "claude-sonnet-5-5";

const MODULE_LABELS = {
  audit: "Audit IA",
  audits: "Audit IA",
  interventions: "Formation IA",
  implementations: "Mise en place sur mesure",
  "un-a-un": "Coaching (accompagnement individuel)",
  graphique: "Graphique",
  logo: "Logo Axion-IA",
  proposition: "Ce que propose Axion-IA",
  ville: "Présence locale",
};

/** Jargon refusé : le lecteur est un dirigeant, pas un informaticien. */
const JARGON = new RegExp(
  "(?<![\\p{L}\\p{N}])(?:" +
    [
      "automatis(?:ations?|er|ez|ent|ées?|és|es?)",
      "int[ée]gr(?:ations?|er|ez|ent|ées?|és)",
      "intègr(?:e|es|ent)",
      "workflows?",
      "agents?\\s+IA",
      "LLMs?",
      "mod[èe]les?\\s+de\\s+langage",
      "prompts?",
      "APIs?",
      "CRM",
      "ERP",
      "SaaS",
      "ROI",
      "KPIs?",
      "quick[\\s-]wins?",
      "processus\\s+m[ée]tiers?",
      "impl[ée]ment(?:ations?|er|ez|ent|ées?|és|e|es)",
      "d[ée]ploiements?",
      "scalab(?:le|ilit[ée])",
      "data",
      "pipelines?",
      "onboarding",
      "cas\\s+d['’]\\s*usage",
      "transformations?\\s+(?:digitale|num[ée]rique)s?",
      "maturit[ée]\\s+IA",
      "IA\\s+g[ée]n[ée]rative",
      "machine\\s+learning",
      "chatbots?",
      "benchmarks?",
      "no[\\s-]code",
      "chamboulements?",
    ].join("|") +
    ")(?![\\p{L}\\p{N}])",
  "iu",
);

/** Interdits propres au robot : plus stricts, car personne ne relit sa sortie. */
const INTERDITS_ROBOT = new RegExp(
  [
    "\\bcabinets?\\b",
    "\\d\\s*%",
    "\\b\\d+(?:[.,]\\d+)?\\s*(?:secondes?|minutes?|min|heures?|h|fois)(?![\\p{L}\\p{N}])",
    "\\bgaranti",
    "\\bsans\\s+risque",
    "\\bconsultante?s?\\s+IA\\b",
  ].join("|"),
  "iu",
);

const CONSIGNE = `Tu rédiges les fiches de la banque d'images d'Axion-IA, en français, pour des dirigeants de TPE et PME.

Qui est Axion-IA : Axion IA SAS, start-up française avec des collaborateurs, qui aide les TPE et PME à passer à l'IA en sachant où elle leur est utile, partout en France. Ne la présente jamais autrement que comme une start-up, et n'indique jamais un nombre de personnes.

Offres que tu peux nommer, toujours SANS aucun montant : la Journée IA (audit le matin, formation des équipes l'après-midi), les formations, l'audit IA, la mise en place sur mesure, le coaching (accompagnement individuel).

Langage de dirigeant, sans jargon : phrases courtes, « vous », le bénéfice d'abord, l'IA ensuite. Mots interdits : automatisation, intégration, implémentation, workflow, agent IA, LLM, modèle de langage, prompt, API, CRM, ERP, SaaS, ROI, KPI, quick win, processus métier, déploiement, data, pipeline, onboarding, cas d'usage, transformation digitale ou numérique, maturité IA, IA générative, machine learning, chatbot, benchmark, no-code, chamboulement.

Interdits absolus, dans tous les champs :
- aucun prix, tarif ni montant ;
- aucun chiffre ni pourcentage de résultat, aucune durée gagnée, aucun résultat promis, jamais « garanti » ni « sans risque » ;
- aucun superlatif, aucun « numéro un », aucun « leader » ;
- aucun frais de déplacement, aucun client nommé, aucun témoignage, aucune urgence ;
- ne dis jamais comment l'image a été produite (ni IA, ni générée, ni nom d'outil) ;
- « Grenoble » seulement si la fiche est celle de Grenoble (identifiant ou lieu enregistré) ;
- n'invente rien : décris ce qui est visible. Si l'image affiche un montant, un chiffre ou une promesse, ne le reprends pas.

Contraintes :
- alt : 30-125 caractères, factuel, décrit CE QUI EST VISIBLE. Pas « Image de ».
- caption : 80-200 caractères.
- description : 150-500 caractères.
- meta_title : 60 caractères au plus, terminé par « | Axion-IA ».
- meta_description : 140-160 caractères.
- og_title : 90 caractères au plus.
- og_description : 200 caractères au plus.
- ai_summary : une phrase commençant par « Axion-IA ».
- embed_title : 60 caractères au plus.
- keywords_primary : 1 à 4 mots.
- keywords_secondary : tableau de 5 à 10 mots.
- geo_placename : seulement si l'image montre un lieu identifiable, « Ville, Région, France » ; sinon "".
- geo_region : code ISO à 2 lettres du pays si geo_placename est rempli ; sinon "".

JSON uniquement, sans backticks :
{"alt":"...","caption":"...","description":"...","meta_title":"...","meta_description":"...","og_title":"...","og_description":"...","ai_summary":"...","embed_title":"...","keywords_primary":"...","keywords_secondary":["..."],"geo_placename":"","geo_region":""}`;

const CHAMPS_OBLIGATOIRES = ["alt", "description", "metaTitle", "metaDescription"];

const CHAMPS_CONTROLES = [
  "title",
  "alt",
  "caption",
  "description",
  "metaTitle",
  "metaDescription",
  "ogTitle",
  "ogDescription",
  "aiSummary",
  "embedTitle",
  "keywordsPrimary",
  "keywordsSecondary",
  "geoPlacename",
];

/**
 * Contrôle une fiche avant écriture. Rend le motif du refus, ou `null` si elle est acceptée.
 * `contexte` : { slug, ville } (ville = le lieu enregistré, jamais celui déduit par le modèle).
 */
function controlerFiche(fiche, contexte) {
  for (const nom of CHAMPS_OBLIGATOIRES) {
    if (!fiche[nom]) return `champ vide : ${nom}`;
  }
  for (const nom of CHAMPS_CONTROLES) {
    const brut = fiche[nom];
    const valeur = Array.isArray(brut) ? brut.join(" | ") : brut || "";
    for (const regex of [
      forbiddenClaimsFor(nom, contexte),
      FORBIDDEN_PRODUCTION_MENTION,
      JARGON,
      INTERDITS_ROBOT,
    ]) {
      const extrait = extraitRefuse(regex, valeur);
      if (extrait !== null) return `${nom} : « ${extrait} »`;
    }
  }
  return null;
}

/** Mots tels qu'on les lit, entourés d'espaces (copie de `suite` dans reecriture/unicite.ts). */
function suiteDeMots(texte) {
  const mots = String(texte)
    .normalize("NFC")
    .toLowerCase()
    .replace(/’/g, "'")
    .split(/[^\p{L}\p{N}'-]+/u)
    .filter((m) => /[\p{L}\p{N}]/u.test(m));
  return ` ${mots.join(" ")} `;
}

/**
 * Refuse un titre, une description courte ou une question de FAQ identique à celui d'une autre
 * fiche. `fiche` : { slug, title, metaDescription, faq }, `autres` : même forme. Rend le motif
 * ou `null`. Copie de `controlerDoublon` (reecriture/unicite.ts) : test de synchro.
 */
function controlerDoublon(fiche, autres) {
  const titre = fiche.title ? suiteDeMots(fiche.title) : null;
  const courte = fiche.metaDescription ? suiteDeMots(fiche.metaDescription) : null;
  const questions = new Set((fiche.faq || []).map((q) => suiteDeMots(q.question)));
  for (const autre of autres) {
    if (fiche.slug && autre.slug === fiche.slug) continue;
    const ou = autre.slug || "?";
    if (titre && autre.title && suiteDeMots(autre.title) === titre) {
      return `titre identique à celui de la fiche ${ou}`;
    }
    if (courte && autre.metaDescription && suiteDeMots(autre.metaDescription) === courte) {
      return `description courte identique à celle de la fiche ${ou}`;
    }
    if ((autre.faq || []).some((q) => questions.has(suiteDeMots(q.question)))) {
      return `question de FAQ identique à celle de la fiche ${ou}`;
    }
  }
  return null;
}

module.exports = {
  controlerDoublon,
  MODELE,
  MODULE_LABELS,
  CONSIGNE,
  JARGON,
  INTERDITS_ROBOT,
  FORBIDDEN_CLAIMS,
  FORBIDDEN_CLAIMS_HORS_GRENOBLE,
  FORBIDDEN_PRODUCTION_MENTION,
  estFicheGrenoble,
  forbiddenClaimsFor,
  extraitRefuse,
  controlerFiche,
};
