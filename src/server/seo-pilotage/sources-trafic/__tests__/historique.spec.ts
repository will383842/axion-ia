import { afterEach, describe, expect, it, vi } from "vitest";
import { ajouterSemaine, construireSourcesEcran, SEMAINES_MAX } from "../historique";
import { classerSource } from "../sources";
import { tacheSourcesTrafic } from "../tache";
import type { SemaineSources } from "../types";

const sem = (debut: string, visites: number, source = "bing"): SemaineSources => ({
  debut,
  fin: debut,
  lignes: [{ source: source as never, visites, reservations: null, formulaires: null }],
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("historique hebdomadaire (R18)", () => {
  it("garde les semaines d'avant, remplace la même, trie et borne", () => {
    const h = ajouterSemaine([sem("2026-01-12", 1)], sem("2026-01-05", 2));
    expect(h.map((s) => s.debut)).toEqual(["2026-01-05", "2026-01-12"]);
    expect(ajouterSemaine(h, sem("2026-01-12", 9))[1]?.lignes[0]?.visites).toBe(9);
    const long = Array.from({ length: SEMAINES_MAX }, (_, i) =>
      sem(new Date(Date.UTC(2020, 0, 6 + 7 * i)).toISOString().slice(0, 10), 1),
    );
    expect(ajouterSemaine(long, sem("2030-01-07", 1))).toHaveLength(SEMAINES_MAX);
  });

  it("la tâche n'écrase pas le passé", async () => {
    vi.stubEnv("SOURCES_TRAFIC_ENABLED", "true");
    vi.stubEnv("PLAUSIBLE_API_KEY", "k");
    vi.stubEnv("PLAUSIBLE_SITE_ID", "s");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ results: [] })),
    );
    let ecrit: { historique: SemaineSources[] } | undefined;
    await tacheSourcesTrafic({
      maintenant: new Date("2026-12-21T10:00:00Z"),
      prisma: {
        contentGenConfig: {
          findUnique: async () => ({ value: { historique: [sem("2026-12-07", 4)] } }),
          upsert: async (a: { update: { value: never } }) => void (ecrit = a.update.value),
        },
      } as never,
    });
    expect(ecrit?.historique.map((s) => s.debut)).toEqual(["2026-12-07", "2026-12-14"]);
  });
});

describe("Apple et écran", () => {
  it("référent apple.com classé « apple » ; sans référent rien", () => {
    expect(classerSource("", "https://www.apple.com/x")).toBe("apple");
    expect(classerSource("Direct / None", "")).toBeNull();
  });
  it("une courbe par source, coupure (NaN) avant le premier relevé absent", () => {
    const e = construireSourcesEcran(
      [sem("2026-12-07", 4), sem("2026-12-14", 6, "ia:claude")],
      [{ date: new Date("2026-12-15T00:00:00Z"), nombre: 7 }],
    );
    expect(e.semaines).toEqual(["2026-12-07", "2026-12-14"]);
    expect(e.series).toEqual([
      { source: "bing", visites: [4, 0] },
      { source: "ia:claude", visites: [0, 6] },
    ]);
    expect(e.robotsApple).toBe(7);
    expect(construireSourcesEcran([], null).robotsApple).toBeNull();
  });
});
