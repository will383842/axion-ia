import { describe, expect, it } from "vitest";
import {
  JOURS_AVANT_REVUE_ELAGAGE,
  ageEnJours,
  pageExclueElagage,
  revueElagageDue,
  signalementsElagage,
  type PagePublieeElagage,
} from "../elagage";

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const MAINTENANT = d("2026-11-28");
const PUBLIE_IL_Y_A = (jours: number) => new Date(MAINTENANT.getTime() - jours * 86_400_000);

function page(p: Partial<PagePublieeElagage> & { id: string }): PagePublieeElagage {
  return {
    url: `https://axion-ia.com/fr/blog/${p.id}`,
    titre: p.id,
    categorie: "article",
    publieLe: PUBLIE_IL_Y_A(JOURS_AVANT_REVUE_ELAGAGE),
    impressions90j: 0,
    ...p,
  };
}

describe("éligibilité à l'élagage", () => {
  it("n'est due qu'à partir de 90 jours", () => {
    const recent = page({ id: "recent", publieLe: PUBLIE_IL_Y_A(89) });
    const pile = page({ id: "pile", publieLe: PUBLIE_IL_Y_A(90) });
    expect(revueElagageDue(recent, MAINTENANT)).toBe(false);
    expect(revueElagageDue(pile, MAINTENANT)).toBe(true);
    expect(ageEnJours(pile.publieLe as Date, MAINTENANT)).toBe(90);
  });

  it("compare des jours calendaires UTC, pas un âge exact en millisecondes", () => {
    // Publié à 15:00 UTC, revu à 00:30 UTC le jour J+90 : l'âge exact vaut
    // 89,4 jours, mais le jour UTC a bien 90 jours d'écart.
    const publieLe = new Date("2026-08-30T15:00:00Z");
    const maintenant = new Date("2026-11-28T00:30:00Z");
    const pageJourUtc = page({ id: "jour-utc", publieLe });
    expect(ageEnJours(publieLe, maintenant)).toBe(90);
    expect(revueElagageDue(pageJourUtc, maintenant)).toBe(true);
    expect(signalementsElagage([pageJourUtc], maintenant).signalements).toHaveLength(1);
  });

  it("exclut legal, conversion et les pages non indexables", () => {
    expect(pageExclueElagage(page({ id: "legal", categorie: "legal" }))).toBe(true);
    expect(pageExclueElagage(page({ id: "conv", categorie: "conversion" }))).toBe(true);
    expect(pageExclueElagage(page({ id: "noindex", indexable: false }))).toBe(true);
    expect(pageExclueElagage(page({ id: "article" }))).toBe(false);
  });

  it("une date de publication illisible n'est jamais jugée due", () => {
    expect(revueElagageDue(page({ id: "x", publieLe: new Date("x") }), MAINTENANT)).toBe(false);
  });
});

describe("signalementsElagage", () => {
  it("signale une page à 0 impression mesurée à 90 jours", () => {
    const r = signalementsElagage([page({ id: "a" })], MAINTENANT);
    expect(r.signalements).toHaveLength(1);
    expect(r.signalements[0]).toMatchObject({
      id: "a",
      famille: "elagage-90-jours",
      typePage: "article",
    });
    expect(r.signalements[0]?.motif).toMatch(/Aucune impression en 90 jours/);
    expect(r.impressionsDisponibles).toBe(true);
    expect(r.examinees).toBe(1);
  });

  it("ne signale ni une page jeune, ni une page qui a des impressions", () => {
    const r = signalementsElagage(
      [
        page({ id: "jeune", publieLe: PUBLIE_IL_Y_A(30) }),
        page({ id: "vue", impressions90j: 3 }),
        page({ id: "zero" }),
      ],
      MAINTENANT,
    );
    expect(r.signalements.map((s) => s.id)).toEqual(["zero"]);
    expect(r.examinees).toBe(2); // « vue » et « zero » sont évaluées
  });

  it("une mesure indisponible est NON ÉVALUÉE : jamais un zéro inventé", () => {
    const r = signalementsElagage([page({ id: "a", impressions90j: null })], MAINTENANT);
    expect(r.signalements).toHaveLength(0);
    expect(r.nonEvaluees).toBe(1);
    expect(r.impressionsDisponibles).toBe(false);
    expect(r.examinees).toBe(0);
  });

  it("une mesure aberrante (négative, NaN) est non évaluée", () => {
    for (const v of [-1, Number.NaN, Number.POSITIVE_INFINITY]) {
      const r = signalementsElagage([page({ id: "a", impressions90j: v })], MAINTENANT);
      expect(r.signalements).toHaveLength(0);
      expect(r.nonEvaluees).toBe(1);
    }
  });

  it("exclut les catégories protégées et les pages noindex, même à 0 impression", () => {
    const r = signalementsElagage(
      [
        page({ id: "legal", categorie: "legal" }),
        page({ id: "conv", categorie: "conversion" }),
        page({ id: "noindex", indexable: false }),
        page({ id: "indexe" }),
      ],
      MAINTENANT,
    );
    expect(r.signalements.map((s) => s.id)).toEqual(["indexe"]);
    expect(r.nonEvaluees).toBe(0);
  });

  it("une page sans date de publication est non évaluée", () => {
    const r = signalementsElagage([page({ id: "sans-date", publieLe: null })], MAINTENANT);
    expect(r.signalements).toHaveLength(0);
    expect(r.nonEvaluees).toBe(1);
  });

  it("le signalement ne porte aucune action exécutable ni suppression", () => {
    const r = signalementsElagage([page({ id: "a" })], MAINTENANT);
    const cles = Object.keys(r.signalements[0] ?? {}).sort();
    expect(cles).toEqual(["famille", "id", "motif", "titre", "typePage", "url"]);
    expect(JSON.stringify(r)).not.toMatch(/supprim|delete|noindex\s*:\s*true/);
  });

  it("tri déterministe par URL puis identifiant", () => {
    const r = signalementsElagage(
      [
        page({ id: "z", url: "https://axion-ia.com/b" }),
        page({ id: "a", url: "https://axion-ia.com/a" }),
      ],
      MAINTENANT,
    );
    expect(r.signalements.map((s) => s.id)).toEqual(["a", "z"]);
  });
});
