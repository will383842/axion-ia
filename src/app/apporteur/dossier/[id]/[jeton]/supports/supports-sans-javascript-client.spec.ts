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

// L'écran en tiroirs : UNE exception nommée, le bouton « Envoyer » (le partage du téléphone n'existe que dans
// le navigateur). Tout autre composant de cet écran reste côté serveur.
const ECRAN = join(RACINE, "_v10/supports");
const EXCEPTION = "BoutonEnvoyer.tsx";
const composants = readdirSync(ECRAN).filter((f) => /\.tsx?$/.test(f) && !/\.spec\./.test(f));

describe("onglet Supports : aucun JavaScript client", () => {
  it.each(fichiers)("%s", (f) => {
    expect(readFileSync(f, "utf8")).not.toMatch(/["']use client["']/);
  });
});

describe("écran en tiroirs : un seul composant côté navigateur", () => {
  it.each(composants.filter((f) => f !== EXCEPTION))("%s", (f) => {
    expect(readFileSync(join(ECRAN, f), "utf8")).not.toMatch(/["']use client["']/);
  });

  it("l'exception existe et s'annonce", () => {
    expect(composants).toContain(EXCEPTION);
    expect(readFileSync(join(ECRAN, EXCEPTION), "utf8")).toMatch(
      /^"use client";\n\/\/ use-client:/,
    );
  });
});
