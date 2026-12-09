// F1 (lot L3) : budget de poids — la page fondateur n'ajoute AUCUN composant client
// (« use client » interdit ; elle ne fait que composer le gabarit collaborateur, Server Components).
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DOSSIER = join(process.cwd(), "src/components/equipe/fondateur");

describe("page fondateur : Server Components seulement", () => {
  const fichiers = readdirSync(DOSSIER).filter((f) => f.endsWith(".tsx"));

  it("un seul composant : PageFondateur, qui réutilise le gabarit collaborateur", () => {
    expect(fichiers).toEqual(["PageFondateur.tsx"]);
    const source = readFileSync(join(DOSSIER, "PageFondateur.tsx"), "utf8");
    expect(source).toContain("ProfilCollaborateur");
    expect(source).toContain('palette="collaborateur"');
  });

  it.each(fichiers)("%s : ni « use client », ni hook React, ni couleur hex", (f) => {
    const source = readFileSync(join(DOSSIER, f), "utf8");
    expect(source).not.toMatch(/["']use client["']/);
    expect(source).not.toMatch(/\buse(State|Effect|Reducer|LayoutEffect)\b/);
    expect(source).not.toMatch(/#[0-9a-fA-F]{6}\b/);
  });
});
