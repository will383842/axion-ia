import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Consignes SEO du lien du QR (`/c/`) : hors sitemap, AUCUN `Disallow` (un robot doit pouvoir lire le 302 et son
 * `X-Robots-Tag`), aucun lien vers `/c/` depuis le site. Seul `carte-code.ts` fabrique l'adresse.
 */
const RACINE = resolve(__dirname, "../../..");

function fichiers(dossier: string, sortie: string[] = []): string[] {
  for (const nom of readdirSync(dossier)) {
    if (nom === "node_modules" || nom === ".next") continue;
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) fichiers(chemin, sortie);
    else if (/\.(?:tsx?|mdx?)$/.test(nom) && !/\.spec\.|__tests__/.test(chemin))
      sortie.push(chemin);
  }
  return sortie;
}

describe("le lien du QR des cartes est invisible des robots et du site", () => {
  it("robots.ts : aucun Disallow sur /c", async () => {
    const robots = (await import("@/app/robots")).default();
    const regles = Array.isArray(robots.rules) ? robots.rules : [robots.rules];
    const interdits = regles.flatMap((r) =>
      Array.isArray(r.disallow) ? r.disallow : r.disallow ? [r.disallow] : [],
    );
    expect(interdits.filter((d) => d === "/c" || d.startsWith("/c/"))).toEqual([]);
  });
  it("sitemap.ts et les sitemaps ne contiennent pas /c/", () => {
    const sources = [
      ...fichiers(join(RACINE, "src/app")).filter((f) => /sitemap/i.test(f)),
      ...fichiers(join(RACINE, "src/server/exporters")).filter((f) => /sitemap/i.test(f)),
    ];
    expect(sources.length).toBeGreaterThan(0);
    for (const f of sources) expect(readFileSync(f, "utf8"), f).not.toMatch(/["'`]\/c\/|\/c\/\$\{/);
  });
  it("aucune page ni composant du site n'écrit un lien vers /c/", () => {
    const dossiers = ["src/app/[locale]", "src/components", "src/app/apporteur"].map((d) =>
      join(RACINE, d),
    );
    for (const d of dossiers)
      for (const f of fichiers(d)) {
        expect(readFileSync(f, "utf8"), f).not.toMatch(/["'`]\/c\/|\/c\/\$\{/);
      }
  });
  it("seul carte-code.ts fabrique l'adresse /c/", () => {
    expect(
      readFileSync(join(RACINE, "src/features/apporteurs-reseau/carte-code.ts"), "utf8"),
    ).toMatch(/\/c\//);
  });
});
