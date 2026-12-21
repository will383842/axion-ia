/**
 * Règle de titre unique pour les 21 types de contenu (21/12). SOURCE UNIQUE des
 * longueurs, des consignes de prompt et des contrôles de titre (H1 et metaTitle).
 *
 * Module PUR : aucune entrée-sortie, aucun import de `meta-length` (qui réexporte
 * d'ici). Règle absolue : le code ne COUPE jamais un titre. Un défaut qui reste
 * part tel quel ; la porte qualité (B11) le retient avec un motif lisible.
 */

import { detecterInterdits } from "@/lib/contenu/interdits-publication";
import { MOTS_VIDES } from "../chaine/branchement/slug-seo";
import { REGISTERED_CONTENT_TYPE_NAMES } from "../generators/registered-types";
import { MOTS_OUTILS } from "../quality/article-quality";
import { LONGUEUR_TITRE, refuserH1Impose } from "./titre-longueurs";
import { canonicalizeForKeywordMatch } from "./keyword-match";

export { LONGUEUR_TITRE, refuserH1Impose };

/** Même chaîne que `TITLE_BRAND_SUFFIX` de `src/lib/seo.ts` (non exportée) : un test les compare. */
export const MARQUE_SUFFIXE = " · Axion-IA.com";

/** Part maximale de titres en forme de question sur un lot. */
export const PART_MAX_QUESTIONS = 0.4;

/** Mots-outils qu'un titre ne doit jamais terminer (liste unique de `article-quality`). */
export const MOTS_OUTILS_FIN: ReadonlySet<string> = MOTS_OUTILS;

/** Les 21 types soumis à la règle de titre unique. */
export const TYPES_TITRE_UNIQUE = REGISTERED_CONTENT_TYPE_NAMES;

/** Types locaux (la ville n'est permise que pour eux). Figée ici, testée. */
export const TYPES_LOCAUX = ["case_study_local"] as const;

/** Mots-outils interdits en fin, dérivés de `MOTS_OUTILS_FIN` (aucune liste écrite à la main). */
const LISTE_MOTS_OUTILS_FIN = [...MOTS_OUTILS_FIN].join(", ");

export const META_TITLE_RULE = `"metaTitle" : titre de la page dans Google, de 38 à 45 caractères espaces compris, SANS la marque (la page ajoute « · Axion-IA.com »). Phrase entière et autonome : jamais un début de phrase coupé, jamais de points de suspension, jamais un mot-outil en dernier mot (${LISTE_MOTS_OUTILS_FIN}). Le mot-clé principal figure dans les 3 premiers mots ; « IA » n'est pas obligatoire en tête. Nomme le gain concret pour l'organisation (temps rendu, erreurs évitées, coûts maîtrisés, clients mieux servis), sans jargon ni calque anglais (« Best … for … », « Top 10 … in … », « Pain point → solution » interdits). Ville seulement si la page est locale. Pas de question si le H1 en est déjà une. Ce n'est PAS le H1 recopié : reformule plus court.`;

export const H1_RULE = `"title" (H1) : de 45 à 70 caractères, une phrase entière, vouvoiement, mot-clé dans les 3 premiers mots, gain nommé ; ville seulement si la page est locale. Au plus 4 titres sur 10 sont des questions : préfère l'affirmation quand le sujet le permet.`;

/** Bloc que TOUS les générateurs interpolent. */
export const REGLE_TITRES_PROMPT = `${H1_RULE}\n${META_TITLE_RULE}`;

export type DefautMetaTitre =
  | "vide"
  | "longueur"
  | "marque"
  | "points_suspension"
  | "fin_mot_outil"
  | "mot_cle_loin"
  | "doctrine";

const RE_MARQUE = /Axion[-\s\u00a0\u202f]?IA/i;
const RE_POINTS = /(…|\.\.\.)\s*$/u;

/** Mots significatifs : « intelligence artificielle » = « IA », mots vides et élisions (d', l') retirés, pluriel en « s » replié. */
function motsSignificatifs(s: string): string[] {
  return canonicalizeForKeywordMatch(s)
    .split(" ")
    .filter((m) => m.length > 0 && !MOTS_VIDES.has(m))
    .map((m) => (m.length > 3 && m.endsWith("s") ? m.slice(0, -1) : m));
}

function dernierMot(t: string): string {
  const m = t
    .trim()
    .replace(/[\s.,;:!?…»)"'’]+$/u, "")
    .toLowerCase()
    .split(/\s+/);
  return m[m.length - 1] ?? "";
}

export function verifierMetaTitre(
  mt: string | null | undefined,
  opts?: { motCle?: string | null | undefined },
): DefautMetaTitre[] {
  const t = (mt ?? "").trim();
  if (!t) return ["vide"];
  const d: DefautMetaTitre[] = [];
  const { min, max } = LONGUEUR_TITRE.metaTitle;
  if (t.length < min || t.length > max) d.push("longueur");
  if (RE_MARQUE.test(t)) d.push("marque");
  if (RE_POINTS.test(t)) d.push("points_suspension");
  const dernier = dernierMot(t);
  if (dernier && MOTS_OUTILS_FIN.has(dernier)) d.push("fin_mot_outil");
  const motCle = opts?.motCle?.trim();
  if (motCle) {
    const significatif = motsSignificatifs(motCle).find((m) => m.length > 1);
    if (significatif && !motsSignificatifs(t).slice(0, 3).includes(significatif))
      d.push("mot_cle_loin");
  }
  return d;
}

export function verifierH1(
  h1: string | null | undefined,
): Array<"vide" | "longueur" | "points_suspension"> {
  const t = (h1 ?? "").trim();
  if (!t) return ["vide"];
  const d: Array<"vide" | "longueur" | "points_suspension"> = [];
  if (t.length < LONGUEUR_TITRE.h1.min || t.length > LONGUEUR_TITRE.h1.max) d.push("longueur");
  if (RE_POINTS.test(t)) d.push("points_suspension");
  return d;
}

function estUnite(t: string, motCle?: string | null): boolean {
  const { min, max } = LONGUEUR_TITRE.metaTitle;
  return t.length >= min && t.length <= max && verifierMetaTitre(t, { motCle }).length === 0;
}

/**
 * Rend le texte entier ou le préfixe EXACT qui s'arrête à un séparateur (« : », « — », « – »),
 * s'il forme un metaTitle valide ; sinon `null`. Ne coupe jamais.
 */
export function extraireUniteEntiere(
  texte: string | null | undefined,
  motCle?: string | null,
): string | null {
  const t = (texte ?? "").trim();
  if (!t) return null;
  const i = t.search(/:|—|–/u);
  if (i > 0) {
    const avant = t.slice(0, i).trim();
    if (estUnite(avant, motCle)) return avant;
  }
  return estUnite(t, motCle) ? t : null;
}

/**
 * Codes de doctrine (promesse de résultat, mot fort, stat inventée…) relevés dans un titre.
 * Le financement public est jugé interdit ici : un titre n'a aucune raison d'en parler.
 */
export function codesDoctrineTitre(t: string): string[] {
  return detecterInterdits(t, { actualite: false, financementPublicAutorise: false }).map(
    (d) => d.code,
  );
}

/** Motif lisible d'un rejet (sans citer le candidat ni le mot fautif : B01 relit ce texte). */
export function motifRejetMetaTitre(
  source: string,
  defauts: readonly DefautMetaTitre[],
  codes: readonly string[],
): string {
  const lib = defauts
    .filter((d) => d !== "doctrine")
    .map((d) => LIBELLE_DEFAUT_META[d])
    .concat(codes.length ? [`doctrine (${codes.join(", ")})`] : []);
  return `Le titre de la page proposé (${source}) est refusé : ${lib.join(" ; ")}.`;
}

export type SourceMetaTitre = "csv" | "brief" | "question" | "aucune";

/**
 * Choix du metaTitle, dans l'ordre : celui du plan (CSV), celui du stratège (brief), l'unité entière
 * de la question, sinon `null`. Un candidat sans défaut est retenu tel quel ; chaque candidat écarté
 * est rendu dans `ecartes` (« meta_titre_ecarte:<source>:<défauts> ») pour le journal.
 */
export function choisirMetaTitre(e: {
  impose?: string | null | undefined;
  brief?: string | null | undefined;
  question: string;
  motCle: string;
}): {
  metaTitle: string | null;
  source: SourceMetaTitre;
  defauts: DefautMetaTitre[];
  ecartes: string[];
  /** Pourquoi le candidat le plus prioritaire a été refusé ; `null` si rien n'a été refusé. */
  motifRejet: string | null;
} {
  const ecartes: string[] = [];
  const defautsRetenus: DefautMetaTitre[] = [];
  const motifs: string[] = [];
  const essais: Array<[SourceMetaTitre, string | null | undefined]> = [
    ["csv", e.impose],
    ["brief", e.brief],
  ];
  for (const [source, brut] of essais) {
    const mt = brut?.trim();
    if (!mt) continue;
    const defauts = verifierMetaTitre(mt, { motCle: e.motCle });
    const codes = codesDoctrineTitre(mt);
    if (codes.length > 0) defauts.push("doctrine");
    if (defauts.length === 0)
      return { metaTitle: mt, source, defauts: [], ecartes, motifRejet: motifs[0] ?? null };
    ecartes.push(`meta_titre_ecarte:${source}:${defauts.join(",")}`);
    defautsRetenus.push(...defauts);
    motifs.push(motifRejetMetaTitre(source, defauts, codes));
  }
  const depuisQuestion = extraireUniteEntiere(e.question, e.motCle);
  if (depuisQuestion && codesDoctrineTitre(depuisQuestion).length === 0)
    return {
      metaTitle: depuisQuestion,
      source: "question",
      defauts: [],
      ecartes,
      motifRejet: motifs[0] ?? null,
    };
  if (depuisQuestion) {
    defautsRetenus.push("doctrine");
    ecartes.push("meta_titre_ecarte:question:doctrine");
    motifs.push(motifRejetMetaTitre("question", ["doctrine"], codesDoctrineTitre(depuisQuestion)));
  }
  return {
    metaTitle: null,
    source: "aucune",
    defauts: [...new Set(defautsRetenus)],
    ecartes,
    motifRejet: motifs[0] ?? null,
  };
}

/** Part (0-1) de titres en forme de question dans un lot. */
export function partDeQuestions(titres: readonly string[]): number {
  if (titres.length === 0) return 0;
  const q = titres.filter((t) => /\?\s*$/.test(t.trim())).length;
  return q / titres.length;
}

const LIBELLE_DEFAUT_META: Record<DefautMetaTitre, string> = {
  vide: "metaTitle vide",
  longueur: `metaTitle hors de ${LONGUEUR_TITRE.metaTitle.min}-${LONGUEUR_TITRE.metaTitle.max} caractères`,
  marque: "metaTitle avec la marque (la page l'ajoute)",
  points_suspension: "metaTitle terminé par des points de suspension",
  fin_mot_outil: "metaTitle terminé par un mot-outil",
  mot_cle_loin: "mot-clé absent des 3 premiers mots du metaTitle",
  doctrine: "metaTitle contraire à la doctrine (promesse de résultat, mot fort)",
};

/**
 * Défauts lisibles d'un plan (H1 + metaTitle), pour la boucle de correction des générateurs.
 * Liste vide = rien à corriger. `h1Impose` : le H1 est fourni par l'utilisateur, on ne le contrôle pas.
 * Aucun appel au modèle ici : la boucle de correction existante reçoit seulement une condition de plus.
 */
export function decrireDefautsTitres(
  plan: { title?: string | null; metaTitle?: string | null },
  opts?: { motCle?: string | null | undefined; h1Impose?: boolean | undefined },
): string[] {
  const out: string[] = [];
  if (!opts?.h1Impose) {
    for (const d of verifierH1(plan.title)) {
      out.push(
        d === "vide"
          ? "title (H1) vide"
          : d === "longueur"
            ? `title (H1) hors de ${LONGUEUR_TITRE.h1.min}-${LONGUEUR_TITRE.h1.max} caractères (${(plan.title ?? "").trim().length} actuellement)`
            : "title (H1) terminé par des points de suspension",
      );
    }
  }
  for (const d of verifierMetaTitre(plan.metaTitle, { motCle: opts?.motCle })) {
    const base = LIBELLE_DEFAUT_META[d];
    out.push(
      d === "longueur" ? `${base} (${(plan.metaTitle ?? "").trim().length} actuellement)` : base,
    );
  }
  return out;
}

/** Phrase de correction à ajouter au second essai ; vide si aucun défaut. */
export function consigneCorrectionTitres(defauts: readonly string[]): string {
  return defauts.length
    ? ` Défauts relevés à corriger sans rien couper : ${defauts.join(" ; ")}. Reformule des phrases entières.`
    : "";
}
