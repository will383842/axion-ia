/**
 * F145 — le type du titre (`modele` du Plan 2027/365) décide de la forme de
 * l'article ET de sa mise en page. Module PUR (aucun import serveur) : la page
 * le charge aussi.
 *
 * Le type voyage dans `ContentGenJob.inputPayload.plan365.modele`, avec un repère
 * `typeDuTitre: 1` posé par `chargeUtilePlan365`. Sans ce repère (jobs d'avant),
 * on ne lit rien : aucun article déjà en file ou publié ne change de forme.
 */

export const MODELES_TITRE = [
  "guide",
  "guide-pilier",
  "analyse",
  "comparatif",
  "faq",
  "definition",
  "chiffres",
  "selection",
  "actualite",
] as const;

export type ModeleTitre = (typeof MODELES_TITRE)[number];

/** Gabarits de page (même liste que `GABARITS_ARTICLE`, sans l'importer). */
export type GabaritDuTitre =
  "analyse" | "guide" | "comparatif" | "faq" | "definition" | "chiffres" | "selection";

export const GABARIT_PAR_MODELE: Readonly<Record<ModeleTitre, GabaritDuTitre>> = {
  guide: "guide",
  "guide-pilier": "guide",
  analyse: "analyse",
  comparatif: "comparatif",
  faq: "faq",
  definition: "definition",
  chiffres: "chiffres",
  selection: "selection",
  actualite: "analyse",
};

export function estModeleTitre(v: unknown): v is ModeleTitre {
  return typeof v === "string" && (MODELES_TITRE as readonly string[]).includes(v);
}

/** Le modèle du titre si le job porte le repère `typeDuTitre === 1` et un modèle connu, sinon null. */
export function modeleDuPayload(payload: unknown): ModeleTitre | null {
  if (!payload || typeof payload !== "object") return null;
  const plan = (payload as Record<string, unknown>)["plan365"];
  if (!plan || typeof plan !== "object") return null;
  const p = plan as Record<string, unknown>;
  if (p["typeDuTitre"] !== 1) return null;
  return estModeleTitre(p["modele"]) ? p["modele"] : null;
}

const RAPPEL =
  "Cette consigne de forme PRIME sur la progression en 8 sections. Les interdits existants restent en vigueur : pas de hype, pas de prix en dur, aucune invention, aucun chiffre sans source.";

const FORME: Readonly<Record<ModeleTitre, string>> = {
  guide:
    "FORME : GUIDE PAS À PAS. Le cœur de l'article est une suite d'étapes, chacune étant une section <h2>Étape 1 : verbe d'action…</h2> (puis Étape 2, Étape 3…, 3 au moins, numérotation continue d'un bout à l'autre), précédée d'un court contexte et suivie d'un point de vigilance. Ces intertitres d'étape remplacent, pour ces sections, la règle des intertitres en question.",
  "guide-pilier":
    "FORME : DOSSIER PILIER. Un dossier en chapitres (un <h2> par chapitre), avec des étapes numérotées dans un <ol> là où l'on agit, et un récapitulatif en fin de dossier.",
  analyse: "FORME : ANALYSE. Aucune contrainte de forme en plus : suis la progression habituelle.",
  comparatif:
    "FORME : COMPARATIF. Inclure au moins un <table> avec un <thead> et au moins 3 lignes (en-tête compris), comparant les options sur des critères clairs, puis une courte section <h2>Quand choisir A, quand choisir B</h2> (A et B remplacés par les options comparées). Aucun prix en dur dans le tableau : renvoie vers les pages de tarifs ou parle d'ordre de grandeur sans chiffre.",
  faq: "FORME : QUESTIONS-RÉPONSES. Les <h2> sont formulés en questions, chacune avec la réponse d'abord (une à deux phrases directes), puis le détail utile.",
  definition:
    "FORME : DÉFINITION. Ouvre sur la définition en une ou deux phrases, puis explique ce que l'entreprise peut en faire concrètement.",
  chiffres:
    "FORME : CHIFFRES. N'utilise que des chiffres vérifiés et sourcés (source nommée à côté de chaque chiffre) ; s'il n'y en a pas, raisonne sans chiffre plutôt que d'en poser un.",
  selection:
    "FORME : SÉLECTION. Commence par la liste des critères de choix, puis présente les options une à une au regard de ces critères, chacune sous un <h2> qui la nomme (jamais une question).",
  actualite:
    "FORME : ACTUALITÉ. Pose le fait daté, cite la source, puis dis l'impact concret pour une PME.",
};

/** Écrit par la tranche qui TERMINE l'article (le reste de la forme peut n'ouvrir que la première). */
const FIN_DE_FORME: Readonly<Partial<Record<ModeleTitre, string>>> = {
  selection:
    "Termine par une section <h2>Le tableau récapitulatif des options</h2> suivie directement d'un <table> (<thead>, une ligne par option, les critères en colonnes), sans aucun prix en dur.",
  definition:
    "Termine par une section <h2>Les termes liés à connaître</h2> : une liste <ul> des notions voisines réellement employées dans l'article, sans en inventer.",
};

function consigne(m: ModeleTitre, cible: "plan" | "corps", termine = true): string {
  const ou = cible === "plan" ? "le plan (les <h2> et leurs briefs)" : "le corps HTML";
  const forme = termine && FIN_DE_FORME[m] ? `${FORME[m]} ${FIN_DE_FORME[m]}` : FORME[m];
  return `## Forme imposée par le type du titre (${m})\n${forme}\nElle s'applique à ${ou}. ${RAPPEL}\n\n`;
}

export function consigneFormePlan(m: ModeleTitre): string {
  return consigne(m, "plan");
}

/** Position de la tranche d'expansion (corps écrit en plusieurs appels). */
export interface TrancheCorps {
  isFirst: boolean;
  isLast: boolean;
}

/** Modèles dont la forme porte un élément principal UNIQUE : tranche qui l'écrit (comparatif : fin, après les options). */
const ELEMENT_UNIQUE: Readonly<Partial<Record<ModeleTitre, keyof TrancheCorps>>> = {
  comparatif: "isLast",
};
/** Modèles dont la forme est une règle d'ouverture : seule la première tranche la porte. */
const OUVERTURE_SEULE: ReadonlySet<ModeleTitre> = new Set(["definition", "selection", "actualite"]);

const SUITE =
  "Garde la forme de l'article ; ne répète ni l'ouverture ni le tableau/la liste principale déjà écrits.";

/**
 * Consigne de forme du corps. Sans `tranche` ou en un seul appel (première ET dernière) : complète.
 * Corps en plusieurs tranches : l'ouverture seulement en tranche 1, l'élément principal unique
 * (<table> du comparatif) dans une seule tranche, version courte ailleurs. Les étapes du guide
 * courent sur toutes les tranches : chacune reçoit la consigne complète.
 */
export function consigneFormeCorps(m: ModeleTitre, tranche?: TrancheCorps): string {
  if (!tranche || (tranche.isFirst && tranche.isLast)) return consigne(m, "corps");
  const cle = ELEMENT_UNIQUE[m];
  const porteComplet = cle ? tranche[cle] : OUVERTURE_SEULE.has(m) ? tranche.isFirst : true;
  if (porteComplet) return consigne(m, "corps", tranche.isLast);
  const fin = tranche.isLast && FIN_DE_FORME[m] ? ` ${FIN_DE_FORME[m]}` : "";
  return `## Forme imposée par le type du titre (${m})\n${SUITE}${fin} ${RAPPEL}\n\n`;
}
