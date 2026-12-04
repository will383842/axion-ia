import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

/**
 * Plan § 3.3 : le composant est un composant SERVEUR, +0 octet de JavaScript client. Ce test lit
 * le code (et non le rendu) : un `"use client"`, `next/image`, un hook d'effet ou un chargement
 * prioritaire ajouteraient du JS ou dégraderaient le LCP.
 */
const RACINE = join(process.cwd(), "src/components/epingles");

function fichiers(dossier: string): string[] {
  return readdirSync(dossier).flatMap((nom) => {
    const chemin = join(dossier, nom);
    return statSync(chemin).isDirectory() ? fichiers(chemin) : [chemin];
  });
}

const SOURCES = fichiers(RACINE).filter((f) => /\.(ts|tsx)$/.test(f));

describe("src/components/epingles/** : aucun JavaScript client", () => {
  it("il y a au moins le composant", () => {
    expect(SOURCES.some((f) => f.endsWith("InfographiesDeLaPage.tsx"))).toBe(true);
  });

  for (const f of SOURCES) {
    const code = readFileSync(f, "utf8")
      // on ignore les commentaires : ils ont le droit de nommer ce qui est interdit
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/(^|[^:])\/\/.*$/gm, "$1");
    const nom = f.slice(RACINE.length + 1);

    it(`${nom} : ni "use client", ni next/image, ni hook d'état ou d'effet`, () => {
      expect(code).not.toMatch(/["']use client["']/);
      expect(code).not.toMatch(/from\s+["']next\/image["']/);
      expect(code).not.toMatch(/\buse(Effect|LayoutEffect|State|Reducer|Ref|Transition)\b/);
      expect(code).not.toMatch(/\bnext\/dynamic\b/);
    });

    it(`${nom} : ni priority, ni fetchPriority, ni préchargement (image sous la ligne de flottaison)`, () => {
      expect(code).not.toMatch(/\bpriority\b/);
      expect(code).not.toMatch(/fetchPriority|fetchpriority/);
      expect(code).not.toMatch(/\bpreload\b|ReactDOM\.preload|rel=["']preload["']/);
    });

    it(`${nom} : aucun gestionnaire d'événement (INP inchangé)`, () => {
      expect(code).not.toMatch(/\bon(Click|Load|Error|Mouse\w*|Key\w*|Focus|Change)\s*=/);
    });
  }
});
