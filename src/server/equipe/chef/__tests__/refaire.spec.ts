import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { planDepuisRaisons } from "../refaire";
import { dernierRegardAtteint } from "../dernier-regard";

describe("planDepuisRaisons (lot 6)", () => {
  it("ne retient que les sections reprenables, jamais « page », majeurs d'abord, bornés", () => {
    const plan = planDepuisRaisons([
      { section: "page", code: "seo_sujet_flou", gravite: "majeur" },
      { section: "presentation", code: "inexistant", gravite: "majeur" },
      { section: "presentation", code: "seo_sujet_flou", gravite: "majeur" },
    ]);
    expect(plan.map((p) => p.section)).toEqual(["presentation"]);
    expect(planDepuisRaisons(null)).toEqual([]);
    expect(planDepuisRaisons("x")).toEqual([]);
  });
});

describe("dernier regard (lot 6)", () => {
  const t0 = new Date("2026-12-10T10:00:00Z");
  it("apparaît à 48 h, pas avant", () => {
    expect(dernierRegardAtteint(t0, new Date("2026-12-12T09:59:00Z"))).toBe(false);
    expect(dernierRegardAtteint(t0, new Date("2026-12-12T10:00:00Z"))).toBe(true);
    expect(dernierRegardAtteint(null, t0)).toBe(false);
  });
});
