/**
 * Les questions dont la personne peut corriger le texte dans l'aperçu (B2c2).
 * Les périodes et les citations `terrain_*` ne sont pas proposées : on les change par « Modifier mes réponses ».
 */
import {
  QUESTIONS_APPORTEUR_V2,
  QUESTIONS_COMMUNES_APPORTEUR_V2,
} from "@/lib/equipe/donnees/questionnaires";
import { SECTIONS_PAGE, questionsAmeliorables } from "@/lib/equipe/sections-page";
import { estQuestionAvecTexte } from "@/server/equipe/textes/ecrire";

export function estCorrigeable(id: string): boolean {
  return estQuestionAvecTexte(id) && !/_periode$/.test(id) && !id.startsWith("terrain_");
}

/** Identifiant → longueur maximale (`max` de la question). */
export function maxDeQuestion(id: string): number | null {
  const q = [...QUESTIONS_COMMUNES_APPORTEUR_V2, ...QUESTIONS_APPORTEUR_V2].find(
    (x) => x.id === id,
  );
  return q ? q.max : null;
}

export function questionsCorrigeables(): string[] {
  return questionsAmeliorables().filter(estCorrigeable);
}

/** Questions corrigeables groupées par section, dans l'ordre de `SECTIONS_PAGE`. */
export function sectionsCorrigeables(): {
  id: (typeof SECTIONS_PAGE)[number]["id"];
  questions: string[];
}[] {
  const ok = new Set(questionsCorrigeables());
  return SECTIONS_PAGE.map((s) => ({
    id: s.id,
    questions: s.questions.filter((q) => ok.has(q)),
  })).filter((s) => s.questions.length > 0);
}
