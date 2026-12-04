import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { detecterInterditsSurface } from "@/lib/contenu/interdits-publication";
import { construire } from "../../../../../scripts/contenu/plan-365-vers-ts.mjs";
import { PLAN_365 } from "../donnees";

const racine = join(__dirname, "../../../../..");
const norm = (t: string) =>
  t
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

describe("plan 365 — données générées", () => {
  it("365 entrées, identifiants et jours uniques, du 2026-12-01 au 2027-11-30", () => {
    expect(PLAN_365).toHaveLength(365);
    expect(new Set(PLAN_365.map((s) => s.id)).size).toBe(365);
    expect(new Set(PLAN_365.map((s) => s.jourCible)).size).toBe(365);
    for (const s of PLAN_365) expect(s.jourCible).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const jours = PLAN_365.map((s) => s.jourCible).sort();
    expect(jours[0]).toBe("2026-12-01");
    expect(jours[364]).toBe("2027-11-30");
  });

  it("est synchrone avec le CSV de docs/ (rougit si le CSV change sans `pnpm contenu:plan-365`)", () => {
    const csv = readFileSync(join(racine, "docs/contenu/plan-editorial-365.csv"), "utf8");
    expect(PLAN_365).toEqual(construire(csv));
  });

  it("questions et mots-clés principaux uniques", () => {
    expect(new Set(PLAN_365.map((s) => norm(s.question))).size).toBe(365);
    expect(new Set(PLAN_365.map((s) => norm(s.motCle))).size).toBe(365);
  });

  it("aucune question de plus de 140 caractères", () => {
    for (const s of PLAN_365) expect(s.question.length, s.id).toBeLessThanOrEqual(140);
  });

  it("aucun motif interdit sur question et mot-clé", () => {
    for (const s of PLAN_365) {
      const r = detecterInterditsSurface(
        { question: s.question, motCle: s.motCle },
        { actualite: false, financementPublicAutorise: false },
      );
      expect(r, s.id).toEqual([]);
    }
  });

  it("le script refuse un CSV malformé", () => {
    expect(() => construire("a;b\n1;2\n")).toThrow(/colonnes/);
  });
});
