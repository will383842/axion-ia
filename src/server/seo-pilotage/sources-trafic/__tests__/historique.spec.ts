import { afterEach, describe, expect, it, vi } from "vitest";
import { classerUserAgent } from "../../geo/robots-ia";
import {
  ajouterSemaine,
  construireSourcesEcran,
  lireSourcesEcran,
  SEMAINES_MAX,
} from "../historique";
import { classerSource } from "../sources";
import { tacheSourcesTrafic } from "../tache";
import type { SemaineSources } from "../types";

const sem = (debut: string, visites: number, source = "bing"): SemaineSources => ({
  debut,
  fin: debut,
  lignes: [{ source: source as never, visites, reservations: null, formulaires: null }],
});

const sem7 = (debut: string, visites: number): SemaineSources => ({
  ...sem(debut, visites),
  fin: new Date(Date.parse(debut) + 6 * 86_400_000).toISOString().slice(0, 10),
});

function stubPlausible(visites: number) {
  vi.stubEnv("SOURCES_TRAFIC_ENABLED", "true");
  vi.stubEnv("PLAUSIBLE_API_KEY", "k");
  vi.stubEnv("PLAUSIBLE_SITE_ID", "s");
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      Response.json({ results: [{ dimensions: ["Bing", ""], metrics: [visites] }] }),
    ),
  );
}

async function passage(jour: string, historique: SemaineSources[]) {
  let ecrit: { historique: SemaineSources[] } | undefined;
  await tacheSourcesTrafic({
    maintenant: new Date(`${jour}T10:00:00Z`),
    prisma: {
      contentGenConfig: {
        findUnique: async () => ({ value: { historique } }),
        upsert: async (a: { update: { value: never } }) => void (ecrit = a.update.value),
      },
    } as never,
  });
  return ecrit?.historique ?? [];
}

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
    stubPlausible(3);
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
    expect(ecrit?.historique.map((s) => [s.debut, s.lignes[0]?.visites])).toEqual([
      ["2026-12-07", 4],
      ["2026-12-14", 3],
    ]);
  });

  it("premier passage : la semaine précédente est gardée aussi", async () => {
    stubPlausible(3);
    const h = await passage("2026-12-21", []);
    expect(h.map((s) => s.debut)).toEqual(["2026-12-07", "2026-12-14"]);
  });

  it("passages à des jours différents : recouvrement gardé quand des jours seraient perdus", async () => {
    stubPlausible(3);
    const h = await passage("2026-12-23", [sem7("2026-12-07", 4), sem7("2026-12-14", 5)]);
    expect(h.map((s) => [s.debut, s.fin, s.lignes[0]?.visites])).toEqual([
      ["2026-12-07", "2026-12-13", 4],
      ["2026-12-14", "2026-12-20", 5],
      ["2026-12-16", "2026-12-22", 3],
    ]);
  });

  it("second passage avant 7 jours : aucun jour perdu", async () => {
    stubPlausible(3);
    // Semaines gardées du 7 au 20/12 ; second passage trois jours après (fenêtre du 17 au 23).
    const h = await passage("2026-12-24", [sem7("2026-12-07", 4), sem7("2026-12-14", 5)]);
    expect(h.map((s) => s.debut)).toEqual(["2026-12-07", "2026-12-14", "2026-12-17"]);
    // Passage régulier suivant : la semaine intermédiaire, entièrement recouverte, disparaît.
    const suite = await passage("2026-12-28", h);
    expect(suite.map((s) => s.debut)).toEqual(["2026-12-07", "2026-12-14", "2026-12-21"]);
  });

  it("écran : périmé au-delà de 15 jours", () => {
    const h = [sem7("2026-12-07", 4)];
    const le = (j: string) => construireSourcesEcran(h, null, new Date(`${j}T10:00:00Z`)).perime;
    expect(le("2026-12-28")).toBe(false);
    expect(le("2026-12-29")).toBe(true);
  });
});

describe("Apple et écran", () => {
  it("Applebot est lu sous le nom que le relevé des robots écrit", async () => {
    const enregistre = classerUserAgent("Mozilla/5.0 (compatible; Applebot/0.1)")!.robot;
    const e = await lireSourcesEcran(
      {
        contentGenConfig: { findUnique: async () => null },
        robotIaJour: {
          findMany: async (a: { where: { robot: { startsWith: string } } }) =>
            enregistre.startsWith(a.where.robot.startsWith)
              ? [{ date: new Date("2026-12-15T00:00:00Z"), nombre: 7 }]
              : [],
        },
      } as never,
      "cle",
      new Date("2026-12-16T00:00:00Z"),
    );
    expect(e?.robotsApple).toBe(7);
  });
  it("référent apple.com classé « apple » ; sans référent rien", () => {
    expect(classerSource("", "https://www.apple.com/x")).toBe("apple");
    expect(classerSource("Direct / None", "")).toBeNull();
  });
  it("une courbe par source, source absente d'une semaine relevée comptée 0", () => {
    const e = construireSourcesEcran(
      [sem("2026-12-07", 4), sem("2026-12-14", 6, "ia:claude")],
      [{ date: new Date("2026-12-15T00:00:00Z"), nombre: 7 }],
      new Date("2026-12-16T00:00:00Z"),
    );
    expect(e.semaines).toEqual(["2026-12-07", "2026-12-14"]);
    expect(e.series).toEqual([
      { source: "bing", visites: [4, 0] },
      { source: "ia:claude", visites: [0, 6] },
    ]);
    expect(e.robotsApple).toBe(7);
    expect(construireSourcesEcran([], null, new Date()).robotsApple).toBeNull();
  });
});
