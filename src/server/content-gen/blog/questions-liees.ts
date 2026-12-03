/**
 * « Questions liées » d'un article : seulement des questions du même thème.
 * Fonctions PURES (aucune base) appelées par `loadPeopleAlsoAsk`.
 */

import { jetonsArticle } from "@/data/external-links/pertinence-sujet";

/** Mots présents dans presque tous les titres : ils ne prouvent aucun thème commun. */
const MOTS_GENERIQUES: ReadonlySet<string> = new Set([
  "ia",
  "intelligence",
  "artificielle",
  "2025",
  "2026",
  "2027",
  "entreprise",
  "entreprises",
  "pme",
  "tpe",
  "guide",
  "france",
  "axion",
]);

export interface ArticleCourant {
  readonly slug: string;
  readonly titre: string;
  readonly categorieId: string | null;
  readonly villes: ReadonlyArray<string>;
}

export interface QuestionCandidate extends ArticleCourant {
  readonly isNews: boolean;
  readonly question: string;
  readonly publieLe: Date | null;
}

function motsDeSujet(texte: string): Set<string> {
  return new Set([...jetonsArticle(texte)].filter((mot) => !MOTS_GENERIQUES.has(mot)));
}

const citeGrenoble = (texte: string): boolean => texte.toLowerCase().includes("grenoble");

/**
 * Candidats du même thème que l'article courant, du plus proche au moins proche
 * (puis du plus récent au plus ancien). Moins de `minimum` résultats → aucun.
 */
export function choisirQuestionsLiees(
  courant: ArticleCourant,
  candidats: ReadonlyArray<QuestionCandidate>,
  { limite = 5, minimum = 2 }: { limite?: number; minimum?: number } = {},
): QuestionCandidate[] {
  const motsCourants = motsDeSujet(courant.titre);
  const villesCourantes = new Set(courant.villes);
  const pageGrenoble = villesCourantes.has("grenoble") || citeGrenoble(courant.titre);

  const notes: Array<{ candidat: QuestionCandidate; score: number }> = [];
  for (const candidat of candidats) {
    if (candidat.slug === courant.slug) continue;
    if (candidat.villes.some((ville) => !villesCourantes.has(ville))) continue;
    if (!pageGrenoble && (citeGrenoble(candidat.question) || citeGrenoble(candidat.titre))) {
      continue;
    }
    let score = 0;
    for (const mot of motsDeSujet(`${candidat.titre} ${candidat.question}`)) {
      if (motsCourants.has(mot)) score++;
    }
    const memeCategorie =
      courant.categorieId !== null && candidat.categorieId === courant.categorieId;
    if (score >= 2 || (score >= 1 && memeCategorie)) notes.push({ candidat, score });
  }

  notes.sort(
    (a, b) =>
      b.score - a.score ||
      (b.candidat.publieLe?.getTime() ?? 0) - (a.candidat.publieLe?.getTime() ?? 0),
  );

  const retenus: QuestionCandidate[] = [];
  const vues = new Set<string>();
  for (const { candidat } of notes) {
    if (retenus.length >= limite) break;
    const cle = candidat.question.trim().toLowerCase();
    if (cle.length === 0 || vues.has(cle)) continue;
    vues.add(cle);
    retenus.push(candidat);
  }
  return retenus.length >= minimum ? retenus : [];
}
