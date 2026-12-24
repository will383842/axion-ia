// @vitest-environment node
/**
 * P-dc-1 — garde du code : aucune page indexable ne bride les extraits (Google et moteurs d'IA).
 * `data-nosnippet` n'est admis que sur les encarts publicitaires des partenaires.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = resolve(__dirname, "../../../src");
const ENCARTS = ["components/partenaires/"];

function fichiers(dossier: string, out: string[] = []): string[] {
  for (const nom of readdirSync(dossier)) {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) {
      if (!/^(node_modules|__tests__|generated)$/.test(nom)) fichiers(chemin, out);
    } else if (/\.tsx?$/.test(nom) && !/\.(spec|test)\.tsx?$/.test(nom)) out.push(chemin);
  }
  return out;
}

const CODE = fichiers(SRC).map((f) => [f.slice(SRC.length + 1), readFileSync(f, "utf8")] as const);

/** Objets `robots: { … }` des métadonnées (un niveau d'imbrication : `googleBot`). */
const OBJET_ROBOTS = /\brobots:\s*\{(?:[^{}]|\{[^{}]*\})*\}/g;

describe("directives d'extrait dans le code", () => {
  it("data-nosnippet seulement sur les encarts partenaires", () => {
    const fautifs = CODE.filter(
      ([f, c]) =>
        /<[a-z][^<>]*\bdata-nosnippet\b/i.test(c) && !ENCARTS.some((e) => f.startsWith(e)),
    ).map(([f]) => f);
    expect(fautifs).toEqual([]);
  });

  it("aucun max-snippet autre que -1", () => {
    const fautifs = CODE.filter(([, c]) => /["']max-snippet["']\s*:(?!\s*-1\b)/.test(c)).map(
      ([f]) => f,
    );
    expect(fautifs).toEqual([]);
  });

  it("nosnippet, noarchive et nocache seulement sur des pages noindex", () => {
    const fautifs = CODE.filter(([, c]) =>
      [...c.matchAll(OBJET_ROBOTS)].some(
        ([objet]) =>
          /\b(nosnippet|noarchive|nocache):\s*true/.test(objet) && !/\bindex:\s*false/.test(objet),
      ),
    ).map(([f]) => f);
    expect(fautifs).toEqual([]);
  });

  it("TÉMOIN — le motif lit bien un objet robots avec googleBot", () => {
    const source = 'robots: { index: true, googleBot: { "max-snippet": -1 }, noarchive: true }';
    expect(source.match(OBJET_ROBOTS)?.[0]).toBe(source);
  });
});
