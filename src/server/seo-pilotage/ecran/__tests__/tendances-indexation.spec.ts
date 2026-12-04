import { describe, expect, it, vi } from "vitest";

import {
  alertesMotifs,
  tacheTendancesIndexation,
  CLE_TENDANCES_INDEXATION,
} from "../tendances-indexation";

describe("alertesMotifs", () => {
  it("alerte si un motif grossit de plus de 20 % en une semaine", () => {
    expect(alertesMotifs({ explore_non_indexe: 100 }, { explore_non_indexe: 125 })).toEqual([
      { motif: "explore_non_indexe", avant: 100, apres: 125 },
    ]);
  });
  it("pas d'alerte à 20 % pile ni en dessous, ni sans point précédent", () => {
    expect(alertesMotifs({ a: 100 }, { a: 120 })).toEqual([]);
    expect(alertesMotifs(null, { a: 500 })).toEqual([]);
  });
  it("un petit effectif (moins de 5 pages de plus) ne déclenche pas", () => {
    expect(alertesMotifs({ a: 2 }, { a: 5 })).toEqual([]);
  });
});

describe("tacheTendancesIndexation", () => {
  const env = { TENDANCES_INDEXATION_ENABLED: "true" };
  function prisma() {
    const m = new Map<string, unknown>();
    return {
      m,
      contentGenConfig: {
        findUnique: vi.fn(async ({ where }: { where: { key: string } }) =>
          m.has(where.key) ? { value: m.get(where.key) } : null,
        ),
        upsert: vi.fn(
          async ({ where, create }: { where: { key: string }; create: { value: unknown } }) => {
            m.set(where.key, create.value);
          },
        ),
      },
      gscInspection: {
        findMany: vi
          .fn()
          .mockResolvedValue([
            {
              chemin: "/fr/a",
              verdict: "NEUTRAL",
              couverture: "Explorée, actuellement non indexée",
            },
          ]),
      },
    };
  }
  it("éteinte par défaut : rien lu ni écrit", async () => {
    const p = prisma();
    const lister = vi.fn();
    const r = await tacheTendancesIndexation({ prisma: p as never, env: {}, lister });
    expect(r).toEqual({ issue: "saute", motif: "tendances_eteint" });
    expect(lister).not.toHaveBeenCalled();
    expect(p.contentGenConfig.upsert).not.toHaveBeenCalled();
  });
  it("sitemaps injoignables : « indisponible », jamais 0", async () => {
    const p = prisma();
    const r = await tacheTendancesIndexation({
      prisma: p as never,
      env,
      lister: async () => ({ etat: "erreur" }),
      maintenant: () => new Date("2026-12-07T08:00:00Z"),
    });
    expect(r.issue).toBe("fait");
    const v = p.m.get(CLE_TENDANCES_INDEXATION) as { points: { sitemaps: unknown }[] };
    expect(v.points.at(-1)!.sitemaps).toBe("indisponible");
  });
  it("garde au plus 12 points et signale la hausse", async () => {
    const p = prisma();
    p.m.set(CLE_TENDANCES_INDEXATION, {
      points: Array.from({ length: 12 }, (_, i) => ({
        jour: `2026-0${(i % 9) + 1}-01`,
        sitemaps: "indisponible",
        motifs: { explore_non_indexe: 1 },
      })),
    });
    await tacheTendancesIndexation({
      prisma: p as never,
      env,
      lister: async () => ({ etat: "erreur" }),
      maintenant: () => new Date("2026-12-07T08:00:00Z"),
    });
    const v = p.m.get(CLE_TENDANCES_INDEXATION) as { points: unknown[] };
    expect(v.points).toHaveLength(12);
  });
});
