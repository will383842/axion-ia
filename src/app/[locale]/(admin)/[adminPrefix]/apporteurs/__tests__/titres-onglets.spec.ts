// Titres d'onglet de la console des apporteurs : chaque page en a un, et il dit « Axion-IA.com ».

import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const RACINE = path.join(process.cwd(), "src/app/[locale]/(admin)/[adminPrefix]/apporteurs");

const pages = readdirSync(RACINE, { recursive: true, encoding: "utf8" })
  .filter((f) => path.basename(f) === "page.tsx")
  .sort();

/** Titre posé par ce fichier (`metadata.title`), ou null. */
function titreDe(fichier: string): string | null {
  if (!existsSync(fichier)) return null;
  const bloc = /export const metadata: Metadata = \{[\s\S]*?\};/.exec(
    readFileSync(fichier, "utf8"),
  );
  return bloc ? (/title:\s*"([^"]*)"/.exec(bloc[0])?.[1] ?? null) : null;
}

/** La page, sinon le layout le plus proche dans la rubrique (règle de Next). */
function titreEffectif(page: string): string | null {
  const propre = titreDe(path.join(RACINE, page));
  if (propre) return propre;
  for (let d = path.dirname(page); ; d = path.dirname(d)) {
    const t = titreDe(path.join(RACINE, d, "layout.tsx"));
    if (t || d === ".") return t;
  }
}

describe("titres d'onglet de la rubrique apporteurs", () => {
  it("la rubrique a des pages (la garde mesure quelque chose)", () => {
    expect(pages.length).toBeGreaterThan(20);
  });

  it.each(pages)("%s : titre avec « Axion-IA.com »", (page) => {
    const titre = titreEffectif(page);
    expect(titre).not.toBeNull();
    expect(titre).toContain("Axion-IA.com");
    expect(titre).not.toMatch(/Axion-IA(?!\.com)/);
  });
});
