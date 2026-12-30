import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * REFONTE-443. `.admin-button-refuse` ne porte que des couleurs : sans
 * `.admin-button`, le bouton est brut (ni marge, ni arrondi, ni hauteur).
 */

const SRC = path.join(process.cwd(), "src");

/** Seule exception : fichier d'un autre domaine, à corriger par sa session. */
const EXCEPTIONS = ["app/[locale]/(admin)/[adminPrefix]/podcast/[id]/page.tsx"];

/** Les chaînes littérales qui posent le refus sans la forme. */
function refusSansForme(source: string): string[] {
  // Un commentaire qui cite la classe ne pose rien.
  const code = source.replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "");
  return [...code.matchAll(/"([^"\n]*)"|'([^'\n]*)'|`([^`]*)`/g)]
    .map((m) => m[1] ?? m[2] ?? m[3] ?? "")
    .filter((chaine) => {
      const mots = chaine.split(/\s+/);
      return mots.includes("admin-button-refuse") && !mots.includes("admin-button");
    });
}

const fichiers = readdirSync(SRC, { recursive: true, encoding: "utf8" })
  .map((f) => f.replace(/\\/g, "/"))
  .filter((f) => /\.tsx?$/.test(f) && !/\.(spec|test)\.tsx?$/.test(f));

describe("bouton de refus de la console : forme complète", () => {
  it("le détecteur voit la faute et laisse la forme complète", () => {
    expect(refusSansForme('<b className="admin-button-refuse w-1" />')).toHaveLength(1);
    expect(refusSansForme('d ? "admin-button-refuse" : "admin-button"')).toHaveLength(1);
    expect(refusSansForme('<b className="admin-button admin-button-refuse" />')).toEqual([]);
  });

  it("aucun `admin-button-refuse` sans `admin-button` dans la même classe", () => {
    const fautifs = fichiers.filter(
      (f) =>
        !EXCEPTIONS.includes(f) && refusSansForme(readFileSync(path.join(SRC, f), "utf8")).length,
    );
    expect(fautifs).toEqual([]);
  });

  it("l'exception nommée est encore nécessaire", () => {
    for (const f of EXCEPTIONS) {
      expect(refusSansForme(readFileSync(path.join(SRC, f), "utf8")), f).not.toEqual([]);
    }
  });
});
