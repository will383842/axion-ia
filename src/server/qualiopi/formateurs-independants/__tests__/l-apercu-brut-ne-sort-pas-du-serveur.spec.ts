/**
 * Fiche I2-4-S1 (point 4) — garde de source : l'aperçu BRUT d'un e-mail (HTML non masqué,
 * liens personnels en clair) ne doit jamais être joignable depuis le navigateur.
 *
 * Deux fonctions rendent ce brut : `apercuGabarit` (`server/email/envoi-monde`) et
 * `apercuBrutServeurSeulement` (formateurs). La garde est par NOM, sur tout `src/` : seuls les
 * fichiers listés peuvent les écrire, ce qui refuse aussi un réexport ou un import renommé.
 * L'`apercu` des apporteurs (`apercu-envoi.ts`) est masqué : il a ses propres tests.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, it } from "vitest";

const RACINE = join(process.cwd(), "src");
const ENVOIS = "src/server/qualiopi/formateurs-independants/envois.ts";
const AUTORISES: Record<string, readonly string[]> = {
  apercuGabarit: ["src/server/email/envoi-monde.ts", ENVOIS],
  apercuBrutServeurSeulement: [ENVOIS],
};

function fichiers(dossier: string, sortie: string[] = []): string[] {
  for (const nom of readdirSync(dossier)) {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) {
      if (nom === "node_modules" || nom === "__tests__") continue;
      fichiers(chemin, sortie);
    } else if (/\.(ts|tsx)$/.test(nom) && !/\.(spec|test)\.tsx?$/.test(nom)) {
      sortie.push(chemin);
    }
  }
  return sortie;
}

function fautes(rel: string, source: string): string[] {
  return Object.entries(AUTORISES)
    .filter(([nom, permis]) => !permis.includes(rel) && new RegExp(`\\b${nom}\\b`).test(source))
    .map(([nom]) => `${rel} : « ${nom} »`);
}

describe("l'aperçu brut ne sort pas du serveur", () => {
  it("l'aperçu formateur non masqué n'est plus exporté sous le nom « apercu »", () => {
    const source = readFileSync(join(process.cwd(), ENVOIS), "utf8");
    expect(source).not.toMatch(/export\s+(async\s+)?function\s+apercu\s*\(/);
    expect(source).toMatch(/export\s+(async\s+)?function\s+apercuBrutServeurSeulement\s*\(/);
  });

  it("aucun autre fichier de src/ n'écrit le nom d'un aperçu brut", () => {
    const tous = fichiers(RACINE);
    // Témoin : le balayage lit bien les fichiers.
    expect(tous.length).toBeGreaterThan(500);
    const trouvees = tous.flatMap((f) =>
      fautes(relative(process.cwd(), f).replace(/\\/g, "/"), readFileSync(f, "utf8")),
    );
    expect(trouvees).toEqual([]);
  });

  it("test du test : la garde reconnaît un import fautif", () => {
    expect(
      fautes("src/x.tsx", `import { apercuBrutServeurSeulement as a } from "../envois";`),
    ).toHaveLength(1);
    expect(fautes("src/x.ts", `export { apercuGabarit } from "./envoi-monde";`)).toHaveLength(1);
    expect(fautes("src/x.ts", `import { apercuLecteurFormateur } from "../envois";`)).toEqual([]);
  });
});
