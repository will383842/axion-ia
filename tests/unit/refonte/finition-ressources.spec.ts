import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Finition visuelle des pages de ressources (groupe D, 22/12/2026) : verrous des défauts corrigés.
 * Lecture des feuilles statiques seulement (aucun rendu).
 */
const lire = (nom: string): string =>
  readFileSync(join(process.cwd(), "public/refonte/pages", nom), "utf8").replace(
    /\/\*[\s\S]*?\*\//g,
    "",
  );

describe("FAQ : chiffre décoratif des tuiles", () => {
  it("est écrit une seule fois (deux pseudo-éléments affichaient « 1818 », « 99 »)", () => {
    const occurrences = lire("faq.css").match(/content:\s*attr\(data-n\)/g) ?? [];
    expect(occurrences).toHaveLength(1);
  });
});

describe("Simulateur : devise du bandeau « limites »", () => {
  it("garde une taille de titre au téléphone malgré le plancher de 16 px", () => {
    const css = lire("simulateur.css");
    const plancher = css.indexOf("font-size: max(16px, 1em) !important");
    const devise = css.indexOf(".p27 .roi27 p.h2");
    expect(plancher).toBeGreaterThan(-1);
    expect(devise).toBeGreaterThan(plancher);
  });
});

describe("Glossaire : « Comment lire ce glossaire »", () => {
  it("borne la largeur de ligne du texte (charte V1 : 62 caractères au plus)", () => {
    expect(lire("glossaire.css")).toMatch(/#lire p\{[^}]*max-width:62ch/);
  });
});

describe("Ressources : cartes des dernières publications", () => {
  it("la date ne se coupe pas", () => {
    expect(lire("ressources.css")).toMatch(/\.gr-flux \.gr-meta time\{white-space:nowrap\}/);
  });
});

describe("Blog : feuille de la page liste", () => {
  const css = lire("blog-liste.css");
  it("toutes les règles sont sous .p27, sans couleur en dur", () => {
    const hors = [...css.matchAll(/([^{}@]+)\{/g)]
      .map((m) => (m[1] ?? "").trim())
      .filter((s) => s && !/^(?:media\b.*)$/.test(s))
      .flatMap((s) => s.split(","))
      .map((s) => s.trim())
      .filter((s) => s && !s.startsWith(".p27"));
    expect(hors).toEqual([]);
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
  });
  it("chaque ligne de texte d'une carte a sa rangée (le crédit photo s'écrivait par-dessus la date)", () => {
    const rangee = (classe: string): number =>
      Number(
        new RegExp(`\\.b-card \\.${classe} \\{[^}]*grid-row: (\\d+);`).exec(css)?.[1] ?? Number.NaN,
      );
    const rangees = ["b-kick", "b-ct", "b-chapo", "b-meta", "bl-credit"].map(rangee);
    expect(rangees).toEqual([1, 2, 3, 4, 5]);
    // Une rangée de plus pour l'image, en haut de la carte.
    expect(css).toContain(`grid-row: span ${rangees.length + 1};`);
  });
  it("ne vise que la grille de la page liste, jamais le gabarit d'article", () => {
    const selecteurs = [...css.matchAll(/([^{}@]+)\{/g)]
      .map((m) => (m[1] ?? "").trim())
      .filter((s) => s.startsWith(".p27"));
    expect(selecteurs.length).toBeGreaterThan(0);
    for (const s of selecteurs) {
      for (const un of s.split(",")) expect(un).toContain("#derniers");
    }
  });
});
