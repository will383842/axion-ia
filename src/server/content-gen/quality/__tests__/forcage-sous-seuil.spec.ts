import { describe, expect, it } from "vitest";
import {
  CRITERES_REFUS_ABSOLUS,
  CLE_FORCAGE_SOUS_SEUIL,
  evaluerForcageSousSeuil,
  type EntreeForcage,
} from "../forcage-sous-seuil";

const criteresOk = ["B01", "B03", "B14", "B15", "B02"].map((id) => ({ id, statut: "ok" }));

const base = (o: Partial<EntreeForcage> = {}): EntreeForcage => ({
  role: "super_admin",
  userId: "u1",
  email: "a@b.c",
  motif: "Article utile, la note est basse sur la lisibilité seulement.",
  confirme: true,
  maintenant: new Date("2026-12-17T10:00:00Z"),
  contentType: "blog_article",
  score: 60,
  seuilMin: 75,
  sortie: { title: "t" },
  doctrineCheckPassed: true,
  fautesSurface: 0,
  criteresPorte: criteresOk,
  verdictCreeLe: new Date("2026-12-17T09:30:00Z"),
  jobModifieLe: new Date("2026-12-17T09:00:00Z"),
  plafond: { plafond: 3, publies: 1 },
  env: {},
  ...o,
});

describe("évaluerForcageSousSeuil", () => {
  it("accepte le cas nominal et pose le marqueur", () => {
    const r = evaluerForcageSousSeuil(base());
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect((r.sortie as Record<string, unknown>)[CLE_FORCAGE_SOUS_SEUIL]).toMatchObject({
        par: "u1",
        score: 60,
        seuilMin: 75,
      });
    }
  });

  it.each(["admin", "editor", "reader"])("refuse le rôle %s", (role) => {
    expect(evaluerForcageSousSeuil(base({ role }))).toMatchObject({ ok: false, code: "role" });
  });

  it("exige la confirmation et un motif de 20 caractères", () => {
    expect(evaluerForcageSousSeuil(base({ confirme: false }))).toMatchObject({
      code: "confirmation",
    });
    expect(evaluerForcageSousSeuil(base({ motif: "trop court" }))).toMatchObject({ code: "motif" });
    expect(evaluerForcageSousSeuil(base({ motif: " ".repeat(30) }))).toMatchObject({
      code: "motif",
    });
  });

  it("refuse si la note n'est pas sous le seuil ou est inconnue", () => {
    expect(evaluerForcageSousSeuil(base({ score: 75 }))).toMatchObject({ code: "score" });
    expect(evaluerForcageSousSeuil(base({ score: null }))).toMatchObject({ code: "score" });
  });

  // Rougit si le bouton laisse passer un critère interdit.
  describe.each(CRITERES_REFUS_ABSOLUS)("refus absolu %s", (id) => {
    it.each(["echec", "non_evalue"])("statut %s", (statut) => {
      const criteres = criteresOk.map((c) => (c.id === id ? { ...c, statut } : c));
      expect(evaluerForcageSousSeuil(base({ criteresPorte: criteres }))).toMatchObject({
        ok: false,
        code: "porte",
      });
    });
    it("critère absent du verdict", () => {
      const criteres = criteresOk.filter((c) => c.id !== id);
      expect(evaluerForcageSousSeuil(base({ criteresPorte: criteres }))).toMatchObject({
        ok: false,
        code: "porte",
      });
    });
  });

  it("refuse sans verdict de la porte, ou illisible (échec fermé)", () => {
    expect(evaluerForcageSousSeuil(base({ criteresPorte: null }))).toMatchObject({ code: "porte" });
    expect(evaluerForcageSousSeuil(base({ criteresPorte: "x" }))).toMatchObject({ code: "porte" });
    expect(evaluerForcageSousSeuil(base({ criteresPorte: [{ id: 1 }] }))).toMatchObject({
      code: "porte",
    });
  });

  it("refuse tout autre critère en échec", () => {
    const criteres = [...criteresOk, { id: "B09", statut: "echec" }];
    expect(evaluerForcageSousSeuil(base({ criteresPorte: criteres }))).toMatchObject({
      code: "porte",
    });
  });

  it("refuse doctrine non réussie et interdits de publication", () => {
    expect(evaluerForcageSousSeuil(base({ doctrineCheckPassed: false }))).toMatchObject({
      code: "doctrine",
    });
    expect(evaluerForcageSousSeuil(base({ doctrineCheckPassed: null }))).toMatchObject({
      code: "doctrine",
    });
    expect(evaluerForcageSousSeuil(base({ fautesSurface: 1 }))).toMatchObject({ code: "interdit" });
  });

  it("refuse une affirmation contredite, et une preuve absente quand elle est exigée", () => {
    const contredite = {
      barrieresRelecture: [
        {
          code: "fact-check-claude",
          detail: {
            contredites: 1,
            non_verifiees: 0,
            constats: [{ statut: "refutee", affirmation: "x" }],
          },
        },
      ],
    };
    expect(evaluerForcageSousSeuil(base({ sortie: contredite }))).toMatchObject({ code: "faits" });
    const env = {
      CONTENT_GEN_FACTCHECK_CLAUDE: "true",
      CONTENT_GEN_BLOG_CLAUDE: "true",
      CONTENT_GEN_CLAUDE_TYPES: "blog_article",
    };
    expect(evaluerForcageSousSeuil(base({ env }))).toMatchObject({ code: "faits" });
    expect(evaluerForcageSousSeuil(base({ env, sortie: { factCheckClaudePasse: true } })).ok).toBe(
      true,
    );
  });

  it("respecte le plafond du jour (atteint ou illisible)", () => {
    expect(evaluerForcageSousSeuil(base({ plafond: { plafond: 3, publies: 3 } }))).toMatchObject({
      code: "plafond",
    });
    expect(evaluerForcageSousSeuil(base({ plafond: null }))).toMatchObject({ code: "plafond" });
  });

  it("refuse un verdict antérieur au texte actuel (ou absent de date)", () => {
    const r = evaluerForcageSousSeuil(
      base({
        verdictCreeLe: new Date("2026-12-17T08:59:59Z"),
        jobModifieLe: new Date("2026-12-17T09:00:00Z"),
      }),
    );
    expect(r).toMatchObject({ ok: false, code: "porte" });
    if (!r.ok) expect(r.raison).toContain("antérieur au texte actuel");
    expect(evaluerForcageSousSeuil(base({ verdictCreeLe: null }))).toMatchObject({ code: "porte" });
  });
  it("accepte un verdict daté du même instant que la dernière modification", () => {
    const t = new Date("2026-12-17T09:00:00Z");
    expect(evaluerForcageSousSeuil(base({ verdictCreeLe: t, jobModifieLe: t })).ok).toBe(true);
  });
});
