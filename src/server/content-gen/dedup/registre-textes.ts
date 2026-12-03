// Registre central des textes (étude docs/seo/ANTI-DOUBLON-ETUDE.md, plan §1-§3).
//
// Module PUR : aucune base, aucun réseau, aucun effet de bord. Il prend des « blocs »
// { page, type, texte }, les normalise, et rend les questions de FAQ et les paragraphes
// qui reviennent sur trop de pages. Il ne bloque rien par lui-même : c'est le test
// `tests/unit/seo/aucun-doublon-central.spec.ts` (cliquet) qui l'appelle aujourd'hui, et
// le générateur d'articles pourra l'appeler plus tard (PR suivante).
//
// Aucune nouvelle copie de Jaccard : on réutilise `shingles` (quality/plagiarism.ts) et
// `jaccardEnsembles` (generators/anti-duplicate-check.ts).

import { shingles } from "../quality/plagiarism";
import { jaccardEnsembles } from "../generators/anti-duplicate-check";

export type TypeBloc = "faq-question" | "paragraphe";

export interface BlocTexte {
  /** Identifiant de la page (ex. « ville/lyon », « service/chatbot »). */
  readonly page: string;
  readonly type: TypeBloc;
  readonly texte: string;
  /** Noms propres (ville, service) remplacés par un jeton avant comparaison. */
  readonly jetons?: ReadonlyArray<string> | undefined;
}

/** Seuil de ressemblance de deux questions (Jaccard sur bigrammes de mots). */
export const SEUIL_QUESTION_JACCARD = 0.8;
/** Un paragraphe compte à partir de ce nombre de mots. */
export const MIN_MOTS_PARAGRAPHE = 25;
/** Une même question / un même paragraphe peut figurer sur ce nombre de pages au plus. */
export const PAGES_MAX_PAR_TEXTE = 3;

const JETON = "jeton";

const sansAccent = (t: string): string => t.normalize("NFD").replace(/\p{M}/gu, "");

/** Minuscules, sans accents ni ponctuation, espaces réduits, noms propres → jeton. */
export function normaliserTexte(texte: string, jetons: ReadonlyArray<string> = []): string {
  let t = sansAccent(texte).toLowerCase();
  // Les noms les plus longs d'abord : « saint-etienne » avant « saint ».
  const noms = [...jetons]
    .map((j) => sansAccent(j).toLowerCase().trim())
    .filter((j) => j.length > 0)
    .sort((a, b) => b.length - a.length);
  for (const nom of noms) {
    t = t.split(nom).join(` ${JETON} `);
  }
  return t
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export interface GroupeRepete {
  readonly type: TypeBloc;
  /** Texte normalisé du premier bloc du groupe. */
  readonly exemple: string;
  readonly pages: ReadonlyArray<string>;
}

export interface RapportDoublons {
  readonly questionsTotal: number;
  readonly paragraphesTotal: number;
  /** Blocs appartenant à un groupe présent sur plus de `pagesMax` pages. */
  readonly questionsEnExces: number;
  readonly paragraphesEnExces: number;
  readonly tauxQuestions: number;
  readonly tauxParagraphes: number;
  readonly groupes: ReadonlyArray<GroupeRepete>;
}

interface Entree {
  readonly page: string;
  readonly norme: string;
  readonly mots: number;
}

function groupesExacts(entrees: ReadonlyArray<Entree>): Map<string, Entree[]> {
  const m = new Map<string, Entree[]>();
  for (const e of entrees) {
    const l = m.get(e.norme);
    if (l) l.push(e);
    else m.set(e.norme, [e]);
  }
  return m;
}

/**
 * Fusionne les groupes exacts de questions dont les bigrammes se ressemblent (Jaccard ≥ seuil).
 * Union-find sur les représentants : quelques centaines de questions distinctes au plus.
 */
function fusionnerQuestionsProches(exacts: Map<string, Entree[]>): Entree[][] {
  const cles = [...exacts.keys()];
  const ens = cles.map((c) => shingles(c, 2));
  const parent = cles.map((_, i) => i);
  const racine = (i: number): number => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]!]!;
      i = parent[i]!;
    }
    return i;
  };
  for (let i = 0; i < cles.length; i++) {
    for (let j = i + 1; j < cles.length; j++) {
      if (jaccardEnsembles(ens[i]!, ens[j]!) >= SEUIL_QUESTION_JACCARD) {
        parent[racine(j)] = racine(i);
      }
    }
  }
  const out = new Map<number, Entree[]>();
  cles.forEach((c, i) => {
    const r = racine(i);
    const l = out.get(r) ?? [];
    l.push(...exacts.get(c)!);
    out.set(r, l);
  });
  return [...out.values()];
}

/** Analyse un lot de blocs. Pure et déterministe. */
export function analyserDoublons(
  blocs: ReadonlyArray<BlocTexte>,
  pagesMax: number = PAGES_MAX_PAR_TEXTE,
): RapportDoublons {
  const questions: Entree[] = [];
  const paragraphes: Entree[] = [];
  for (const b of blocs) {
    const norme = normaliserTexte(b.texte, b.jetons);
    if (norme === "") continue;
    const mots = norme.split(" ").length;
    if (b.type === "faq-question") questions.push({ page: b.page, norme, mots });
    else if (mots >= MIN_MOTS_PARAGRAPHE) paragraphes.push({ page: b.page, norme, mots });
  }

  const groupes: GroupeRepete[] = [];
  const enExces = (type: TypeBloc, listes: ReadonlyArray<ReadonlyArray<Entree>>): number => {
    let n = 0;
    for (const l of listes) {
      const pages = [...new Set(l.map((e) => e.page))];
      if (pages.length > pagesMax) {
        n += l.length;
        groupes.push({ type, exemple: l[0]!.norme, pages: pages.sort() });
      }
    }
    return n;
  };

  const qEx = enExces("faq-question", fusionnerQuestionsProches(groupesExacts(questions)));
  const pEx = enExces("paragraphe", [...groupesExacts(paragraphes).values()]);
  const taux = (n: number, total: number): number => (total === 0 ? 0 : n / total);
  return {
    questionsTotal: questions.length,
    paragraphesTotal: paragraphes.length,
    questionsEnExces: qEx,
    paragraphesEnExces: pEx,
    tauxQuestions: taux(qEx, questions.length),
    tauxParagraphes: taux(pEx, paragraphes.length),
    groupes: groupes.sort((a, b) => b.pages.length - a.pages.length),
  };
}
