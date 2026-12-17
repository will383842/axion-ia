/**
 * Console « Dépenses » : le plafond appliqué est le secret GitHub, pas une constante du code.
 * La carte ne doit afficher aucun montant de plafond.
 */

import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const SRC = readFileSync(
  path.join(
    process.cwd(),
    "src/app/[locale]/(admin)/[adminPrefix]/content-gen/pilotage/_v2/Depenses.tsx",
  ),
  "utf8",
);

describe("Depenses.tsx : cartes de plafond", () => {
  it("n'affiche aucun montant de plafond issu du code", () => {
    expect(SRC).not.toMatch(/plafondPassageUsd|plafondMensuelUsd/);
  });

  it("dit que le plafond appliqué est le secret GitHub", () => {
    expect(SRC).toMatch(/label="Plafond par passage"/);
    expect(SRC).toMatch(/label="Plafond du mois"/);
    expect(SRC).toMatch(/secret GitHub/);
  });
});
