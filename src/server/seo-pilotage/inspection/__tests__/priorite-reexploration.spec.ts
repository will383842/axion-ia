import { describe, expect, it } from "vitest";

import { cheminsEnAttenteReexploration } from "../reexploration";
import { choisirPages, prioriteDe, type CandidatInspection } from "../priorites";

const MAINTENANT = new Date("2026-12-04T09:00:00.000Z");
const base: CandidatInspection = {
  chemin: "/fr/faq",
  modifieLe: null,
  derniereInspection: new Date("2026-12-03T00:00:00Z"),
  impressions14: 100,
  impressionsPrecedentes14: 100,
  noindex: false,
};

describe("inspection prioritaire des pages modifiées", () => {
  it("une page modifiée en attente de réexploration passe au rang 1", () => {
    expect(prioriteDe({ ...base, reexplorationAttendue: true }, MAINTENANT)).toBe(1);
    expect(prioriteDe(base, MAINTENANT)).toBeNull();
  });
  it("pas plus d'une inspection par jour", () => {
    const c = {
      ...base,
      reexplorationAttendue: true,
      derniereInspection: new Date("2026-12-04T03:00:00Z"),
    };
    expect(prioriteDe(c, MAINTENANT)).toBeNull();
  });
  it("elle passe devant les autres rangs", () => {
    const autre = { ...base, chemin: "/fr/z", derniereInspection: null };
    const r = choisirPages([autre, { ...base, reexplorationAttendue: true }], MAINTENANT, 1);
    expect(r[0]!.chemin).toBe("/fr/faq");
  });
});

describe("cheminsEnAttenteReexploration", () => {
  const T0 = new Date("2026-12-01T00:00:00Z");
  const prisma = (passage: Date | null) =>
    ({
      seoModification: {
        findMany: async () => [{ url: "https://axion-ia.com/fr/faq", appliqueeLe: T0 }],
      },
      gscInspection: {
        groupBy: async () => [{ chemin: "/fr/faq", _max: { dernierPassageRobot: passage } }],
      },
    }) as never;
  it("en attente tant que le robot n'est pas repassé", async () => {
    expect([...(await cheminsEnAttenteReexploration(prisma(null), MAINTENANT))]).toEqual([
      "/fr/faq",
    ]);
    expect(
      (await cheminsEnAttenteReexploration(prisma(new Date("2026-11-20T00:00:00Z")), MAINTENANT))
        .size,
    ).toBe(1);
  });
  it("plus en attente une fois repassé", async () => {
    expect(
      (await cheminsEnAttenteReexploration(prisma(new Date("2026-12-02T00:00:00Z")), MAINTENANT))
        .size,
    ).toBe(0);
  });
});
