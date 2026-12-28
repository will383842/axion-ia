/**
 * Le parcours du Score (`ScoreFlow`, composant client) n'embarque ni la table des secteurs et des
 * régions, ni les textes de la Journée IA, ni la grille tarifaire : il n'en utilise rien, et tout
 * partait pourtant au navigateur par le jeu des imports (28/12/2026).
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = process.cwd();
const DEPART = "src/components/score-ia-pme/ScoreFlow.tsx";

function resoudre(depuis: string, cible: string): string | null {
  const base = cible.startsWith("@/")
    ? path.join("src", cible.slice(2))
    : cible.startsWith(".")
      ? path.join(path.dirname(depuis), cible)
      : null;
  if (!base) return null;
  const candidats = [`${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`];
  return candidats.find((c) => existsSync(path.join(RACINE, c))) ?? null;
}

/** Modules atteints par des imports de valeur (les `import type` et les actions serveur s'arrêtent). */
function modulesAtteints(depart: string): Set<string> {
  const vus = new Set<string>();
  const pile = [depart];
  for (let f = pile.pop(); f !== undefined; f = pile.pop()) {
    if (vus.has(f) || f.startsWith("src/server/")) continue;
    vus.add(f);
    const code = readFileSync(path.join(RACINE, f), "utf8");
    for (const m of code.matchAll(/^(?:import|export)\s+(?!type\b)[^;]*?from\s+"([^"]+)"/gm)) {
      const suivant = resoudre(f, m[1] ?? "");
      if (suivant) pile.push(suivant);
    }
  }
  return vus;
}

describe("poids du parcours client du Score", () => {
  const atteints = modulesAtteints(DEPART);

  it("témoin : le parcours des imports suit bien les modules du Score", () => {
    expect(atteints).toContain("src/content/score-ia-pme/textes.ts");
    expect(atteints).toContain("src/content/premier-contact.ts");
    expect(atteints).toContain("src/lib/score-ia-pme/constantes.ts");
  });

  it.each([
    "src/content/knowledge/sector-tags.ts",
    "src/content/observatoire/questions.ts",
    "src/content/journee-ia-commun.ts",
    "src/content/pricing.ts",
  ])("n'atteint pas %s", (module) => {
    expect(existsSync(path.join(RACINE, module))).toBe(true);
    expect(atteints).not.toContain(module);
  });
});
