import { describe, expect, it, vi } from "vitest";
import { lireIncidentsStockes, tacheVeilleGoogle } from "../index";

describe("G2-1 aller-retour écriture puis lecture", () => {
  it("les incidents écrits par la tâche sont relus tels quels", async () => {
    let stocke: unknown;
    const db = {
      contentGenConfig: {
        upsert: vi.fn(async (a: { create: { value: unknown } }) => {
          stocke = JSON.parse(JSON.stringify(a.create.value));
        }),
        findUnique: vi.fn(async () => ({ value: stocke })),
      },
    } as never;
    await tacheVeilleGoogle({
      prisma: db,
      env: { SEO_VEILLE_GOOGLE_ENABLED: "true" },
      fetcher: vi.fn(
        async () =>
          new Response(
            JSON.stringify([
              { begin: "2026-03-10T08:00:00Z", end: "2026-03-10T14:00:00Z", external_desc: "a" },
              { begin: "2026-03-12T08:00:00Z", external_desc: "b" },
            ]),
          ),
      ) as unknown as typeof fetch,
    });
    expect(await lireIncidentsStockes(db)).toEqual([
      { debut: "2026-03-12T08:00:00.000Z", fin: null, libelle: "b" },
      { debut: "2026-03-10T08:00:00.000Z", fin: "2026-03-10T14:00:00.000Z", libelle: "a" },
    ]);
  });
});
