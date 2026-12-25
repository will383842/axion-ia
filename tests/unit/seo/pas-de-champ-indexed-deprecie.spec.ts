/**
 * K5 (V2-3) : le champ `indexed` des plans du site (Search Console, `contents[].indexed`) est DÉPRÉCIÉ.
 * L'écran du pilotage compte les pages présentes dans Google par motif (inventaire + exports déposés) ;
 * aucun fichier de `content-gen/pilotage/**` ne doit relire `indexees` (issu de `gsc-client.ts`).
 */
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

const RACINE = path.resolve(__dirname, "../../..");
const DOSSIER = path.join(RACINE, "src/app/[locale]/(admin)/[adminPrefix]/content-gen/pilotage");

function fichiers(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = path.join(dir, n);
    if (statSync(p).isDirectory()) return n === "__tests__" ? [] : fichiers(p);
    return /\.(ts|tsx)$/.test(n) ? [p] : [];
  });
}

describe("champ `indexees` déprécié", () => {
  it("n'est lu par aucun fichier de content-gen/pilotage/**", () => {
    const fautifs = fichiers(DOSSIER).filter((f) => /\bindexees\b/.test(readFileSync(f, "utf8")));
    expect(fautifs.map((f) => path.relative(RACINE, f))).toEqual([]);
  });
  it("la colonne « Adresses présentes dans Google » a disparu des plans du site", () => {
    const src = readFileSync(path.join(DOSSIER, "_v2/Indexation.tsx"), "utf8");
    expect(src).not.toContain('header: "Adresses présentes dans Google"');
  });
});
