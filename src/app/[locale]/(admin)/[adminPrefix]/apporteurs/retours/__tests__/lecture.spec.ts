/** Les filtres viennent de l'adresse : tout ce qui est inconnu retombe sur le défaut. */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v }));

import { adresseFiltree, lireFiltres } from "../lecture";

describe("filtres des retours", () => {
  it("défaut : les retours ouverts, page 1", () => {
    expect(lireFiltres({})).toEqual({ type: null, statut: "ouverts", priorite: null, page: 1 });
  });
  it("valeurs inconnues ignorées", () => {
    expect(lireFiltres({ type: "x", statut: "y", priorite: "z", page: "-3" })).toEqual(
      lireFiltres({}),
    );
  });
  it("l'adresse garde les filtres et revient à la page 1 quand on en change", () => {
    const f = lireFiltres({ type: "suggestion", page: "3" });
    expect(adresseFiltree("/r", f, { statut: "clos" })).toBe("/r?type=suggestion&statut=clos");
    expect(adresseFiltree("/r", f, { page: 3 })).toBe("/r?type=suggestion&page=3");
  });
});
