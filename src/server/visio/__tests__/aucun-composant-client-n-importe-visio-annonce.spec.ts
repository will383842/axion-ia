// @vitest-environment node

/**
 * Garde — aucun fichier `"use client"` n'importe `visio-annonce` ni
 * `visio-annonce-textes` : `COMPTES_RENDUS_VISIO_ETAT` n'est pas une variable
 * publique. Dans le navigateur, `process.env` serait vide : l'interrupteur
 * resterait éteint pour le visiteur pendant que le serveur l'a allumé.
 */

import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const SRC = path.join(process.cwd(), "src");

function fichiers(dossier: string): string[] {
  const out: string[] = [];
  for (const nom of readdirSync(dossier)) {
    if (nom === "node_modules" || nom === "generated") continue;
    const complet = path.join(dossier, nom);
    if (statSync(complet).isDirectory()) out.push(...fichiers(complet));
    else if (/\.(ts|tsx)$/.test(nom)) out.push(complet);
  }
  return out;
}

const IMPORTE = /from\s+["'][^"']*visio-annonce(-textes)?["']/;
const USE_CLIENT = /^\s*(?:\/\*[\s\S]*?\*\/\s*|\/\/.*\n\s*)*["']use client["']/;

function fautif(source: string): boolean {
  return USE_CLIENT.test(source) && IMPORTE.test(source);
}

describe("🔴 aucun composant client n'importe visio-annonce", () => {
  it("le parcours voit des fichiers (témoin de non-vacuité)", () => {
    expect(fichiers(SRC).length).toBeGreaterThan(100);
  });

  it("aucun fichier « use client » ne l'importe", () => {
    const fautifs = fichiers(SRC)
      .filter((f) => fautif(readFileSync(f, "utf8")))
      .map((f) => path.relative(process.cwd(), f));
    expect(fautifs).toEqual([]);
  });

  it("🔑 contre-témoin : la règle repère un composant client fautif", () => {
    expect(fautif('"use client";\nimport { X } from "@/server/visio/visio-annonce";')).toBe(true);
    expect(fautif('import { X } from "@/server/visio/visio-annonce";')).toBe(false);
  });
});
