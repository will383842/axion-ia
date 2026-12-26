import { describe, expect, it, vi } from "vitest";

import { lireMotifsParJour } from "../../lecture-unique/etalonnage-indexation";
import { SOURCE_RELEVE_JOUR } from "../releve";

describe("relevé Bing quotidien et motifs d'exclusion", () => {
  it("les compteurs Bing ne sont jamais lus comme des motifs", async () => {
    const findMany = vi.fn(async (_a: unknown) => []);
    await lireMotifsParJour({ seoMotifJour: { findMany } } as never, new Date("2026-01-01"));
    expect(findMany.mock.calls[0]?.[0]).toMatchObject({
      where: { source: { not: SOURCE_RELEVE_JOUR } },
    });
  });

  it("seuls les totaux sont lus : une adresse n'est pas comptée une seconde fois dans sa famille", async () => {
    const findMany = vi.fn(async (_a: unknown) => []);
    await lireMotifsParJour({ seoMotifJour: { findMany } } as never, new Date("2026-01-01"));
    expect(findMany.mock.calls[0]?.[0]).toMatchObject({ where: { famille: "" } });
  });

  it("la source suit chaque ligne : sans elle, l'export et l'inspection s'additionnent", async () => {
    const ligne = { date: new Date("2026-01-05"), motif: "noindex", nombre: 3 };
    const findMany = vi.fn(async (_a: unknown) => [
      { ...ligne, source: "inspection" },
      { ...ligne, source: "export" },
    ]);
    const lues = await lireMotifsParJour(
      { seoMotifJour: { findMany } } as never,
      new Date("2026-01-01"),
    );
    expect(lues.map((l) => l.source)).toEqual(["inspection", "export"]);
    expect(findMany.mock.calls[0]?.[0]).toMatchObject({ select: { source: true } });
  });
});
