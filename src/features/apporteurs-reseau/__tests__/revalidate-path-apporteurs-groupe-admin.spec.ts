// Lot 9 (câblage) : un `revalidatePath` vers la console des apporteurs doit écrire le groupe de
// routes `(admin)` (doc Next : « revalidatePath('/(main)/blog/[slug]', 'page') » avec les groupes).
// Sans lui, le motif ne correspond à aucune page et l'appel est sans effet.
// Périmètre : les 3 fichiers du lot 9. Les autres fichiers (actions-apporteurs, retrait, régime TVA,
// avenant) sont à corriger dans un lot postérieur.
import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const FICHIERS = [
  "actions-changement-iban.ts",
  "actions-reprise-empreintes-iban.ts",
  "actions-modeles-emails.ts",
];

describe("revalidatePath des actions du lot 9", () => {
  for (const f of FICHIERS) {
    it(`${f} : chaque chemin apporteurs contient (admin)`, () => {
      const src = readFileSync(path.join(__dirname, "..", f), "utf8");
      const appels = [...src.matchAll(/revalidatePath\(\s*([`"'])([^`"']*)\1/g)].map((m) => m[2]!);
      const visant = appels.filter((c) => c.includes("apporteurs"));
      expect(visant.length).toBeGreaterThan(0);
      for (const c of visant) expect(c).toContain("/[locale]/(admin)/[adminPrefix]/apporteurs");
    });
  }
});
