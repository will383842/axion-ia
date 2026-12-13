// Le navigateur importe le module PUR des motifs (sans Prisma) ; il n'en a plus de copie.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import * as partage from "@/features/admin-submissions/motifs-effacement";

const lire = (f: string): string => readFileSync(join(__dirname, f), "utf8");

describe("les motifs d'effacement du navigateur", () => {
  it("n'ont plus de copie locale", () => {
    expect(existsSync(join(__dirname, "motifs-effacement.ts"))).toBe(false);
  });

  it("viennent du module partagé, qui n'importe rien (ni Prisma, ni node:crypto)", () => {
    const source = readFileSync(
      join(process.cwd(), "src/features/admin-submissions/motifs-effacement.ts"),
      "utf8",
    );
    expect(source).not.toMatch(/^\s*import\s/m);
    expect(source).not.toMatch(/from\s+["']/);
    expect(partage.MOT_CONFIRMATION).toBe("EFFACER");
    for (const f of ["DialogEffacementCandidats.tsx", "SelectionCandidats.tsx"]) {
      const c = lire(f);
      expect(c).not.toContain("garde-suppression-candidat");
      expect(c).not.toContain('"./motifs-effacement"');
    }
    expect(lire("DialogEffacementCandidats.tsx")).toContain(
      "@/features/admin-submissions/motifs-effacement",
    );
  });
});
