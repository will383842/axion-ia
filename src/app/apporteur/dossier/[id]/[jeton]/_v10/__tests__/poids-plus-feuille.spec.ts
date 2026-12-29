// Le menu « Plus » est dans le fichier de CHAQUE page de l'espace : aucun composant client ne doit y entraîner le
// dictionnaire d'icônes (environ 2 ko compressés par page). Les dessins sont rendus par le serveur et passés en propriété.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = "src/app/apporteur";
// Chargé à la demande (`React.lazy`), dans son propre fichier : hors des fichiers de page.
const DIFFERES = new Set(["OutilsCommunicationV10.tsx"]);

describe("poids : les icônes restent au serveur", () => {
  it("aucun composant client de l'espace n'importe `icones`", () => {
    const fautifs = readdirSync(RACINE, { recursive: true, encoding: "utf8" })
      .filter((f) => /\.tsx?$/.test(f) && !/\.spec\./.test(f) && !f.includes("__tests__"))
      .filter((f) => !DIFFERES.has(f.split(/[\\/]/).at(-1)!))
      .filter((f) => {
        const s = readFileSync(join(RACINE, f), "utf8");
        return /^["']use client["']/m.test(s) && /from\s+["'][^"']*\/icones["']/.test(s);
      });
    expect(fautifs).toEqual([]);
  });
});
