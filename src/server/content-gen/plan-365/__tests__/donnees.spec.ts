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

  it("quatre champs facultatifs (angle, longueur, liens, sources) : bien formés, jamais vides s'ils sont présents", () => {
    let avecSources = 0;
    for (const s of PLAN_365) {
      if (s.angle !== undefined) expect(s.angle.trim().length, s.id).toBeGreaterThan(0);
      if (s.longueurCible !== undefined) {
        expect(Number.isInteger(s.longueurCible), s.id).toBe(true);
        expect(s.longueurCible, s.id).toBeGreaterThan(0);
      }
      if (s.liensInternes !== undefined) {
        expect(s.liensInternes.length, s.id).toBeGreaterThan(0);
        for (const l of s.liensInternes) {
          expect(l, s.id).toMatch(/^\/[^/\s]/);
          expect(l, s.id).not.toMatch(/(^|\/)appel(\/|$)|calendly/i);
        }
        expect(new Set(s.liensInternes).size, s.id).toBe(s.liensInternes.length);
      }
      if (s.sourcesOfficielles !== undefined) {
        avecSources += 1;
        expect(s.sourcesOfficielles.length, s.id).toBeGreaterThan(0);
        for (const x of s.sourcesOfficielles) expect(x.trim(), s.id).toBe(x);
      }
    }
    // La colonne est vide pour une partie du plan : le champ est alors ABSENT, pas une liste vide.
    expect(avecSources).toBeGreaterThan(0);
    expect(avecSources).toBeLessThan(365);
    expect(PLAN_365.filter((s) => s.sourcesOfficielles?.length === 0)).toEqual([]);
  });

  it("l'extension ne change aucun des champs d'origine (E01 relu à la main)", () => {
    const e01 = PLAN_365[0]!;
    expect(e01).toMatchObject({
      n: 1,
      id: "E01",
      motCle: "travailler avec l'IA dans une PME",
      cta: "journee-ia",
      longueurCible: 2200,
      liensInternes: ["/journee-ia", "/implementation/par-fonction", "/glossaire/assistant-ia"],
    });
    expect(e01.sourcesOfficielles).toHaveLength(2);
    expect(e01.angle).toContain("Une semaine décrite poste par poste");
  });

  it("une colonne vide ne produit ni champ ni liste vide", () => {
    const entete = "n;j;s;id;q;m;sec;i;mod;l;p;a;cta;liens;t;sect;pr;src;o;se;sl;al;c";
    const ligne = (src: string, angle: string, liens: string) =>
      [
        1,
        "2026-12-01",
        "mardi",
        "E01",
        "Q ?",
        "mot",
        "",
        "information",
        "guide",
        1200,
        "",
        angle,
        "Diagnostic IA 45 min (échange gratuit) → /contact",
        liens,
        "",
        "",
        "",
        src,
        "",
        "",
        "",
        "audit",
        "PME",
      ].join(";");
    const [a] = construire(`${entete}\n${ligne("", "", "")}\n`);
    expect(a).not.toHaveProperty("sourcesOfficielles");
    expect(a).not.toHaveProperty("angle");
    expect(a).not.toHaveProperty("liensInternes");
    expect(a).toHaveProperty("longueurCible", 1200);
    const [b] = construire(`${entete}\n${ligne(`"A ; B ; A"`, "Angle", "/x | /x | /y")}\n`);
    expect(b).toMatchObject({
      angle: "Angle",
      sourcesOfficielles: ["A", "B"],
      liensInternes: ["/x", "/y"],
    });
  });

  it("le script refuse un CSV malformé", () => {
    expect(() => construire("a;b\n1;2\n")).toThrow(/colonnes/);
  });
});
