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
});
