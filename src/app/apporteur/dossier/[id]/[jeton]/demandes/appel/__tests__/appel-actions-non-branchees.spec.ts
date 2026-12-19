import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";

// Ces trois fichiers ne sont importés que par la carte branchée (`CarteAppelEspace`) et par ce qui lit ?fait= / ?refus=.
const FICHIERS = ["appel-actions", "gestes", "lecture-resultat"];
const DOSSIER = "demandes/appel/";
const RACINE = "src/app/apporteur/dossier/[id]/[jeton]/";
const PERMIS: Record<string, string[]> = {
  "appel-actions": ["demandes/CarteAppelEspace.tsx"],
  gestes: [`${DOSSIER}appel-actions.ts`, "demandes/CarteAppelEspace.tsx"],
  "lecture-resultat": [
    "demandes/CarteAppelEspace.tsx",
    "demandes/page.tsx",
    "demandes/VueDemandes.tsx",
    "_v10/VueDemandesV10.tsx",
  ],
};

describe("gestes de la carte appel : branchés seulement où il faut", () => {
  for (const f of FICHIERS) {
    it(`${f} n'est importé que par ce qui est permis (aucune page, aucun composant)`, () => {
      const chercher = (motif: string, dossier: string): string => {
        try {
          return execFileSync(
            "grep",
            ["-rlE", motif, dossier, "--include=*.ts", "--include=*.tsx"],
            { encoding: "utf8" },
          );
        } catch {
          return ""; // grep sort 1 sans résultat
        }
      };
      // import par chemin complet (n'importe où) ou par « ./nom » depuis le dossier de la carte
      const sortie = chercher(`appel/${f}"`, "src") + chercher(`"\\./${f}"`, `${RACINE}${DOSSIER}`);
      const importeurs = sortie
        .split("\n")
        .filter(Boolean)
        .filter((p) => !p.includes("/__tests__/") && !/\.spec\.tsx?$/.test(p))
        .filter((p) => !p.endsWith(`${DOSSIER}${f}.ts`));
      for (const p of importeurs)
        expect(
          PERMIS[f]!.some((ok) => p.endsWith(ok)),
          p,
        ).toBe(true);
    });
  }
  it("appel-actions n'exporte que quatre fonctions asynchrones et aucun type", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync(
      "src/app/apporteur/dossier/[id]/[jeton]/demandes/appel/appel-actions.ts",
      "utf8",
    );
    const exports = [...src.matchAll(/^export\s+(.*)$/gm)].map((m) => m[1]!);
    expect(exports).toHaveLength(4);
    for (const e of exports) expect(e).toMatch(/^async function \w+\(/);
    expect(
      src.split("\n")[src.split("\n").findIndex((l) => l.includes('"use server"'))],
    ).toBeTruthy();
  });
});
