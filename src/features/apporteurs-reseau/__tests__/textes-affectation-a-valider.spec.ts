/**
 * @vitest-environment node
 */
// [Partie B, PR 13] Les textes non validés restent dormants : aucun écran, aucun e-mail, ni la notice ne les importe.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { NOTICE_DEMANDES_PAGE_EN, NOTICE_DEMANDES_PAGE_FR } from "../textes-affectation-a-valider";

function fichiers(dir: string, sortie: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) {
      if (n !== "node_modules" && n !== "__tests__") fichiers(p, sortie);
    } else if (/\.(ts|tsx)$/.test(n)) sortie.push(p);
  }
  return sortie;
}

describe("textes d'affectation en attente de validation", () => {
  it("aucun fichier de production n'importe le module dormant", () => {
    const hits = fichiers(join(process.cwd(), "src")).filter(
      (f) =>
        !f.endsWith("textes-affectation-a-valider.ts") &&
        readFileSync(f, "utf8").includes("textes-affectation-a-valider"),
    );
    expect(hits).toEqual([]);
  });

  it("la notice FR et EN disent la même chose : rattachement, SIRET cherché, note, effacement", () => {
    for (const t of [NOTICE_DEMANDES_PAGE_FR, NOTICE_DEMANDES_PAGE_EN]) {
      expect(t).toMatch(/SIRET/);
      expect(t.length).toBeGreaterThan(900);
    }
    expect(NOTICE_DEMANDES_PAGE_FR).toContain("note de suivi");
    expect(NOTICE_DEMANDES_PAGE_EN).toContain("follow-up note");
  });

  it("le texte de la notice publiée n'a pas été modifié par cette partie", () => {
    const legal = readFileSync(join(process.cwd(), "src/content/legal.ts"), "utf8");
    expect(legal).not.toContain("note de suivi");
  });
});
