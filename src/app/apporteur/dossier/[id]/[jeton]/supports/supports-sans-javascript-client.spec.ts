import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// L'onglet « Supports » est un composant SERVEUR : aucun `use client`, donc aucun poids de plus au navigateur.
const RACINE = join(process.cwd(), "src/app/apporteur/dossier/[id]/[jeton]");
const fichiers = [
  join(RACINE, "_vues/VueSupports.tsx"),
  ...readdirSync(join(RACINE, "supports"))
    .filter((f) => /\.tsx?$/.test(f) && !/\.spec\./.test(f))
    .map((f) => join(RACINE, "supports", f)),
];

describe("onglet Supports : aucun JavaScript client", () => {
  it.each(fichiers)("%s", (f) => {
    expect(readFileSync(f, "utf8")).not.toMatch(/["']use client["']/);
  });
});
