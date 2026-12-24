import { describe, expect, it } from "vitest";
import { construireReleveBing } from "../ia-bing";

const M = new Date("2026-12-23T10:00:00Z");
const l = (j: string, motif: string, nombre: number) => ({
  date: new Date(`${j}T00:00:00Z`),
  motif,
  nombre,
});

describe("construireReleveBing", () => {
  it("sans ligne : vide et périmé", () => {
    expect(construireReleveBing([], M)).toMatchObject({ etat: "vide", perime: true, dernier: {} });
  });
  it("garde le dernier relevé et l'historique des liens", () => {
    const r = construireReleveBing(
      [l("2026-12-22", "plans_total", 3), l("2026-12-21", "liens_entrants", 5)],
      M,
    );
    expect(r.dernier).toEqual({ plans_total: 3 });
    expect(r.liens).toEqual([{ jour: "2026-12-21", nombre: 5 }]);
    expect(r.perime).toBe(false);
  });

  it("`cle_refusee` ne compte ni pour la date ni pour la fraîcheur", () => {
    const r = construireReleveBing(
      [l("2026-12-23", "cle_refusee", 0), l("2026-12-15", "plans_total", 3)],
      M,
    );
    expect(r.dernierReleve).toBe("2026-12-15");
    expect(r.perime).toBe(true);
    expect(r.dernier).toEqual({ plans_total: 3, cle_refusee: 0 });
  });
  it("clé refusée seule : signalée sans dater de relevé ; un refus ancien est oublié", () => {
    const seul = construireReleveBing([l("2026-12-23", "cle_refusee", 1)], M);
    expect(seul).toMatchObject({ etat: "vide", dernierReleve: null, dernier: { cle_refusee: 1 } });
    const ancien = construireReleveBing(
      [l("2026-12-10", "cle_refusee", 1), l("2026-12-23", "plans_total", 3)],
      M,
    );
    expect(ancien.dernier).toEqual({ plans_total: 3 });
  });
});

describe("construireReleveBing, liens et quota vus", () => {
  const l = (date: string, motif: string, nombre: number) => ({
    date: new Date(`${date}T00:00:00Z`),
    motif,
    nombre,
  });
  const maintenant = new Date("2026-12-23T08:00:00Z");
  it("liens entrants anciens : périmés même si le reste du relevé est frais", () => {
    const r = construireReleveBing(
      [l("2026-12-23", "plans_total", 1), l("2026-12-10", "liens_entrants", 4)],
      maintenant,
    );
    expect(r.perime).toBe(false);
    expect(r.liensPerimes).toBe(true);
    expect(
      construireReleveBing([l("2026-12-22", "liens_entrants", 4)], maintenant).liensPerimes,
    ).toBe(false);
  });
});

describe("relevé Bing : les compteurs du médecin (P-bing-6)", () => {
  it("ne datent pas le relevé : un relevé arrêté reste périmé", () => {
    const r = construireReleveBing(
      [
        { date: new Date("2027-01-01T00:00:00Z"), motif: "pages_en_erreur", nombre: 3 },
        { date: new Date("2027-01-10T00:00:00Z"), motif: "medecin_plans_soumis", nombre: 1 },
      ],
      new Date("2027-01-10T09:00:00Z"),
    );
    expect(r.dernierReleve).toBe("2027-01-01");
    expect(r.perime).toBe(true);
    expect(r.dernier).toEqual({ pages_en_erreur: 3 });
  });
});
