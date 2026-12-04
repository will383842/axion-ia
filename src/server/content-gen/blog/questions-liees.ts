/**
 * « Questions liées » d'un article : seulement des questions du même thème.
 * Fonctions PURES (aucune base) appelées par `loadPeopleAlsoAsk`.
 *
 * La ville d'une page se lit dans son TITRE, celle d'un candidat dans son titre et
 * sa question. `Article.mentionedCities` n'est pas utilisé : il liste toute ville
 * citée dans le corps, faux positifs compris.
 */

import { VILLES_CORE } from "@/content/villes/core";
import { VILLES_INDEXEES } from "@/content/villes/villes-indexees";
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
}

export interface QuestionCandidate extends ArticleCourant {
  readonly isNews: boolean;
  readonly question: string;
  readonly publieLe: Date | null;
}

/** Sans accents, traits d'union lus comme des espaces ; la casse est conservée. */
const aplatir = (texte: string): string =>
  texte.normalize("NFD").replace(/\p{M}/gu, "").replace(/-/g, " ");

const motEntier = (motif: string): RegExp =>
  new RegExp(`(?<![\\p{L}\\p{N}])(?:${motif})(?![\\p{L}\\p{N}])`, "giu");

/** Villes indexées seulement. « Le Mans » se reconnaît aussi dans « au Mans ». */
const MOTIFS_VILLES = VILLES_CORE.filter((v) => VILLES_INDEXEES.has(v.slug)).map((v) => ({
  slug: v.slug,
  motif: motEntier(aplatir(v.nameFr).replace(/^Le /, "")),
}));

/** Interdit hors page Grenoble, même sans majuscule. */
const MOTIF_GRENOBLE = motEntier("grenoble|grenoblois(?:es?)?");

const commenceParMajuscule = (mot: string): boolean => /^\p{Lu}/u.test(mot);

/** Villes nommées dans un texte, et ce texte une fois leurs noms retirés. */
export function lireVilles(texte: string): { villes: Set<string>; reste: string } {
  const villes = new Set<string>();
  let reste = aplatir(texte).replace(MOTIF_GRENOBLE, () => {
    villes.add("grenoble");
    return " ";
  });
  for (const { slug, motif } of MOTIFS_VILLES) {
    reste = reste.replace(motif, (mot) => {
      if (!commenceParMajuscule(mot)) return mot;
      villes.add(slug);
      return " ";
    });
  }
  return { villes, reste };
}

/** Les noms de villes ne comptent pas comme mots de thème. */
function motsDeSujet(texteSansVilles: string): Set<string> {
  return new Set([...jetonsArticle(texteSansVilles)].filter((mot) => !MOTS_GENERIQUES.has(mot)));
}

/**
 * Candidats du même thème que l'article courant, du plus proche au moins proche
 * (puis du plus récent au plus ancien). Moins de `minimum` résultats → aucun.
 */
export function choisirQuestionsLiees(
  courant: ArticleCourant,
  candidats: ReadonlyArray<QuestionCandidate>,
  { limite = 5, minimum = 2 }: { limite?: number; minimum?: number } = {},
): QuestionCandidate[] {
  const page = lireVilles(courant.titre);
  const motsCourants = motsDeSujet(page.reste);

  const notes: Array<{ candidat: QuestionCandidate; score: number }> = [];
  for (const candidat of candidats) {
    if (candidat.slug === courant.slug) continue;
    const lu = lireVilles(`${candidat.titre} | ${candidat.question}`);
    if ([...lu.villes].some((ville) => !page.villes.has(ville))) continue;
    let score = 0;
    for (const mot of motsDeSujet(lu.reste)) {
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
