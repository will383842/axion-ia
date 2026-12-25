import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

/**
 * Le titre d'une page de cas est la question que l'on tape. Un infinitif suivi de « ? » (« Suivre un impayé avec
 * l'IA ? ») n'en est pas une : refusé par Will le 25/12/2026.
 */
const VRAIE_QUESTION =
  /^(Comment|Peut-on|Quels?|Quelles?|Qui|Que|Pourquoi|Combien|Quand|Où|Faut-il|L['’]IA peut-elle) .*\?$/;
const SUJET_PUIS_QUESTION = / : (que|comment) .*\?$/;

const DOSSIER = path.join(process.cwd(), "src/content/cas-concrets/enrichis");
const titres = readdirSync(DOSSIER)
  .filter((f) => f.endsWith(".json"))
  .map((f) => {
    const cas = JSON.parse(readFileSync(path.join(DOSSIER, f), "utf8")) as {
      id: string;
      titre_question: string;
    };
    return { id: cas.id, titre: cas.titre_question };
  });

describe("titres des pages de cas", () => {
  it("sont tous de vraies questions", () => {
    expect(titres.length).toBeGreaterThan(500);
    const fautifs = titres.filter(
      ({ titre }) => !VRAIE_QUESTION.test(titre) && !SUJET_PUIS_QUESTION.test(titre),
    );
    expect(fautifs).toEqual([]);
  });

  it("sont tous différents", () => {
    expect(new Set(titres.map(({ titre }) => titre)).size).toBe(titres.length);
  });
});
