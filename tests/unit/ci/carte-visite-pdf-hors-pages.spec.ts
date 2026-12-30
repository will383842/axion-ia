import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Poids : le PDF de la carte se fabrique sur le serveur. Aucune page, aucune mise en page ni aucun fichier
 * `"use client"` n'importe `@react-pdf/renderer` ni `carte-visite-pdf`.
 */
const SRC = resolve(__dirname, "../../../src");
function fichiers(d: string, s: string[] = []): string[] {
  for (const n of readdirSync(d)) {
    const c = join(d, n);
    if (statSync(c).isDirectory()) fichiers(c, s);
    else if (/\.(?:tsx?)$/.test(n) && !/\.spec\./.test(n)) s.push(c);
  }
  return s;
}

describe("le PDF de la carte reste hors des pages", () => {
  const motif = /@react-pdf\/renderer|carte-visite-pdf/;
  it("aucun page.tsx, layout.tsx ni fichier client ne l'importe", () => {
    const fautifs = fichiers(SRC).filter((f) => {
      const t = readFileSync(f, "utf8");
      const page = /[\\/](?:page|layout)\.tsx$/.test(f);
      const client = /^\s*["']use client["']/m.test(t.slice(0, 400));
      return (page || client) && motif.test(t);
    });
    expect(fautifs).toEqual([]);
  });
  it("seules les routes PDF de la carte et du kit importent carte-visite-pdf", () => {
    const importeurs = fichiers(SRC).filter((f) =>
      /from\s+["'][^"']*carte-visite-pdf["']/.test(readFileSync(f, "utf8")),
    );
    expect(importeurs.map((f) => f.replace(/\\/g, "/").replace(/^.*\/src\//, "src/"))).toEqual([
      "src/app/apporteur/dossier/[id]/[jeton]/supports/carte/pdf/route.ts",
      // Le dossier compressé du kit à imprimer contient la carte : route serveur, jamais une page.
      "src/app/apporteur/dossier/[id]/[jeton]/supports/kit/zip/route.ts",
    ]);
  });
});
