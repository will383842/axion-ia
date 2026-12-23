// La clé de <SelectionCandidats> reprend tout ce que l'adresse dit : si une entrée manque,
// la sélection survit à un changement de filtre et désigne des fiches qu'on ne voit plus.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(__dirname, "ListeCandidatsApporteurs.tsx"), "utf8");

function cleDeLaSelection(): string {
  const debut = source.indexOf("<SelectionCandidats");
  expect(debut).toBeGreaterThan(-1);
  const m = /key=\{JSON\.stringify\(\[([\s\S]*?)\]\)\}/.exec(source.slice(debut));
  expect(m).not.toBeNull();
  return m![1]!;
}

describe("la clé de la sélection en lot", () => {
  it.each([
    ["vue", /\bvue\b/],
    ["onglet", /\bonglet\b/],
    ["page", /\bpage\b/],
    ["recherche", /searchParams\["search"\]/],
    ["tri", /filtres\.tri/],
    ["dateFrom", /filtres\.dateFrom/],
    ["dateTo", /filtres\.dateTo/],
    ["tests", /seulementTests/],
    ["doublons", /seulementDoublons/],
  ])("porte %s", (_nom, motif) => {
    expect(cleDeLaSelection()).toMatch(motif);
  });

  it("n'a pas d'autre entrée que ces neuf-là", () => {
    const entrees = cleDeLaSelection()
      .split(/,\s*\n/)
      .map((x) => x.trim())
      .filter(Boolean);
    expect(entrees).toHaveLength(9);
  });
});
