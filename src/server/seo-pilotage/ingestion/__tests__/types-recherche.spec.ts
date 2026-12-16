import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { GscLotResultat, GscSearchAnalyticsParams } from "@/server/content-gen/seo/gsc-client";
import { creerFauxPrisma } from "./faux-prisma";

const dernierJourFinal = vi.fn();
vi.mock("@/server/content-gen/seo/gsc-client", async (orig) => ({
  ...(await orig<typeof import("@/server/content-gen/seo/gsc-client")>()),
  gscDernierJourFinal: dernierJourFinal,
}));

const { tacheIngestionTypes, TYPES_SUPPLEMENTAIRES } = await import("../types-recherche");
const { tacheApparences, CLE_APPARENCES } = await import("../apparences");
const { TYPES_RECHERCHE } = await import("@/server/content-gen/seo/gsc-client");
const TYPES_N = TYPES_RECHERCHE.length;
type DepsApparences = import("../apparences").DepsApparences;

const ok = (rows: GscLotResultat["rows"] = []): GscLotResultat => ({
  etat: "ok",
  rows,
  complet: true,
});
const env = { GSC_TYPES_ENABLED: "true", GSC_APPARENCES_ENABLED: "true" };

beforeEach(() =>
  dernierJourFinal.mockReset().mockResolvedValue({ etat: "ok", jour: "2026-11-24" }),
);

describe("ingestion-gsc-types", () => {
  it("éteinte par défaut : aucun appel", async () => {
    const { prisma } = creerFauxPrisma();
    const recherche = vi.fn();
    const r = await tacheIngestionTypes({ prisma, recherche, env: {} });
    expect(r).toMatchObject({ issue: "saute", motif: "eteinte" });
    expect(recherche).not.toHaveBeenCalled();
  });

  it("stocke chaque type avec le bon typeRecherche", async () => {
    const { prisma, base } = creerFauxPrisma();
    const recherche = vi.fn(async (p: GscSearchAnalyticsParams) =>
      p.dimensions.length === 2 || p.dimensions.includes("query")
        ? ok([
            {
              keys: [
                "2026-11-24",
                "https://axion-ia.com/fr/x",
                ...(p.dimensions.includes("query") ? ["q"] : []),
              ],
              clicks: 1,
              impressions: 5,
              ctr: 0.2,
              position: 3,
            },
          ])
        : ok(),
    );
    await tacheIngestionTypes({ prisma, recherche, env });
    const types = new Set(base.gscPageJour.lignes.map((l) => l["typeRecherche"]));
    expect(types).toEqual(new Set(TYPES_SUPPLEMENTAIRES));
    expect([...types].sort()).toEqual([
      "discover",
      "googleNews",
      "image",
      "video",
      "webMultimodal",
    ]);
  });

  it("Discover, News et Lens (webMultimodal) ne demandent jamais la dimension query", async () => {
    const { prisma } = creerFauxPrisma();
    const recherche = vi.fn(async () => ok());
    await tacheIngestionTypes({ prisma, recherche, env });
    for (const [p] of recherche.mock.calls as unknown as [GscSearchAnalyticsParams][]) {
      if (p.type === "discover" || p.type === "googleNews" || p.type === "webMultimodal") {
        expect(p.dimensions).not.toContain("query");
      }
    }
    const typesAvecRequete = (recherche.mock.calls as unknown as [GscSearchAnalyticsParams][])
      .filter(([p]) => p.dimensions.includes("query"))
      .map(([p]) => p.type);
    expect(new Set(typesAvecRequete)).toEqual(new Set(["image", "video"]));
  });

  it("un 400 sur un type le rend « indisponible » pour lui seul", async () => {
    const { prisma, base } = creerFauxPrisma();
    const recherche = vi.fn(async (p: GscSearchAnalyticsParams): Promise<GscLotResultat> =>
      p.type === "discover" ? { etat: "erreur", rows: [], complet: false, message: "400" } : ok(),
    );
    const r = await tacheIngestionTypes({ prisma, recherche, env });
    if (r.issue !== "fait") throw new Error("attendu fait");
    expect(r.types.find((t) => t.type === "discover")?.etat).toBe("indisponible");
    expect(
      r.types
        .filter((t) => t.etat === "ok")
        .map((t) => t.type)
        .sort(),
    ).toEqual(["googleNews", "image", "video", "webMultimodal"]);
    expect(base.gscImportRun.lignes.some((l) => l["typeRecherche"] === "image")).toBe(true);
  });

  it("un quota arrête tout le passage", async () => {
    const { prisma } = creerFauxPrisma();
    const recherche = vi.fn(async (): Promise<GscLotResultat> => ({
      etat: "quota",
      rows: [],
      complet: false,
    }));
    const r = await tacheIngestionTypes({ prisma, recherche, env });
    expect(recherche).toHaveBeenCalledTimes(1);
    expect(r).toMatchObject({ issue: "saute", motif: "quota" });
  });
});

describe("apparences", () => {
  function baseConfig() {
    const store = new Map<string, unknown>();
    const prisma = {
      contentGenConfig: {
        upsert: vi.fn(
          async ({ where, create }: { where: { key: string }; create: { value: unknown } }) => {
            store.set(where.key, create.value);
          },
        ),
      },
    };
    return { prisma: prisma as unknown as DepsApparences["prisma"], store, brut: prisma };
  }

  it("éteinte par défaut", async () => {
    const { prisma } = baseConfig();
    const recherche = vi.fn();
    expect(await tacheApparences({ prisma, recherche, env: {} })).toMatchObject({ issue: "saute" });
    expect(recherche).not.toHaveBeenCalled();
  });

  it("90 jours, une écriture dans gsc:apparences, 400 → indisponible pour ce type seul", async () => {
    const { prisma, store } = baseConfig();
    const appels: GscSearchAnalyticsParams[] = [];
    const recherche = vi.fn(async (p: GscSearchAnalyticsParams): Promise<GscLotResultat> => {
      appels.push(p);
      if (p.type === "video") return { etat: "erreur", rows: [], complet: false };
      if (p.dimensions.length === 1 && p.dimensions[0] === "searchAppearance") {
        return ok([{ keys: ["AMP_BLUE_LINK"], clicks: 2, impressions: 9, ctr: 0.2, position: 4 }]);
      }
      return ok([{ keys: ["2026-11-20"], clicks: 2, impressions: 9, ctr: 0.2, position: 4 }]);
    });
    await tacheApparences({
      prisma,
      recherche,
      env,
      maintenant: () => new Date("2026-11-27T10:00:00Z"),
    });
    expect(CLE_APPARENCES).toBe("gsc:apparences");
    const v = store.get("gsc:apparences") as {
      types: Record<string, { etat: string; lignes: unknown[] }>;
    };
    expect(v.types["video"]?.etat).toBe("indisponible");
    expect(v.types["web"]?.etat).toBe("ok");
    expect(v.types["web"]?.lignes).toHaveLength(1);
    const web = appels.find((p) => p.type === "web")!;
    expect(web.dimensions).toEqual(["searchAppearance"]);
    const serie = appels.find((p) => p.type === "web" && p.dimensions[0] === "date")!;
    expect(serie.searchAppearanceEquals).toBe("AMP_BLUE_LINK");
    expect(serie.dataState).toBe("final");
    expect(appels.some((p) => p.dimensions.length > 1)).toBe(false);
    expect(web.endDate > web.startDate).toBe(true);
    const jours = (Date.parse(web.endDate) - Date.parse(web.startDate)) / 86_400_000;
    expect(jours).toBeLessThanOrEqual(90);
  });
});

describe("apparences : relevé court (P-gsc-3)", () => {
  it("requête courte en all, 10 jours, jours incomplets exclus, relevé 90 j inchangé", async () => {
    const store = new Map<string, unknown>();
    const prisma = {
      contentGenConfig: {
        upsert: vi.fn(
          async ({ where, create }: { where: { key: string }; create: { value: unknown } }) => {
            store.set(where.key, create.value);
          },
        ),
      },
    } as unknown as DepsApparences["prisma"];
    const appels: GscSearchAnalyticsParams[] = [];
    const recherche = vi.fn(async (p: GscSearchAnalyticsParams): Promise<GscLotResultat> => {
      appels.push(p);
      if (p.dimensions[0] === "searchAppearance") {
        return ok([{ keys: ["X"], clicks: 2, impressions: 9, ctr: 0.2, position: 4 }]);
      }
      if (p.dataState === "all") {
        return {
          etat: "ok",
          complet: true,
          premierJourIncomplet: "2026-11-27",
          rows: [
            { keys: ["2026-11-25"], clicks: 1, impressions: 50, ctr: 0, position: 1 },
            { keys: ["2026-11-27"], clicks: 1, impressions: 3, ctr: 0, position: 1 },
            { keys: ["2026-11-28"], clicks: 1, impressions: 2, ctr: 0, position: 1 },
          ],
        };
      }
      return ok([{ keys: ["2026-11-20"], clicks: 2, impressions: 9, ctr: 0.2, position: 4 }]);
    });
    await tacheApparences({
      prisma,
      recherche,
      env,
      maintenant: () => new Date("2026-11-28T10:00:00Z"),
    });
    const courts = appels.filter((p) => p.dataState === "all");
    expect(courts.length).toBeGreaterThan(0);
    expect(courts[0]!.dimensions).toEqual(["date"]);
    expect(courts[0]!.searchAppearanceEquals).toBe("X");
    expect(courts[0]!.startDate).toBe("2026-11-19");
    expect(courts[0]!.endDate).toBe("2026-11-28");
    const finals = appels.filter((p) => p.dataState === "final");
    expect(finals.every((p) => p.startDate === "2026-08-28")).toBe(true);
    const v = store.get("gsc:apparences") as {
      types: Record<string, { lignes: unknown[] }>;
      court: {
        premierJourIncomplet: string;
        types: Record<string, { lignes: { date: string }[] }>;
      };
    };
    expect(v.types["web"]?.lignes).toHaveLength(1);
    expect(v.court.premierJourIncomplet).toBe("2026-11-27");
    expect(v.court.types["web"]?.lignes.map((l) => l.date)).toEqual(["2026-11-25"]);
  });
});

describe("apparences : l'API refuse date + searchAppearance", () => {
  it("jamais deux dimensions dont searchAppearance ; la série passe par le filtre", async () => {
    const store = new Map<string, unknown>();
    const prisma = {
      contentGenConfig: {
        upsert: vi.fn(
          async ({ where, create }: { where: { key: string }; create: { value: unknown } }) => {
            store.set(where.key, create.value);
          },
        ),
      },
    } as unknown as DepsApparences["prisma"];
    const recherche = vi.fn(async (p: GscSearchAnalyticsParams): Promise<GscLotResultat> => {
      if (p.dimensions.length > 1 && p.dimensions.includes("searchAppearance")) {
        return { etat: "erreur", rows: [], complet: false, message: "400" };
      }
      if (p.dimensions[0] === "searchAppearance") {
        return ok([{ keys: ["VIDEO"], clicks: 1, impressions: 5, ctr: 0, position: 1 }]);
      }
      return ok([{ keys: ["2026-11-20"], clicks: 1, impressions: 5, ctr: 0, position: 1 }]);
    });
    const r = await tacheApparences({
      prisma,
      recherche,
      env,
      maintenant: () => new Date("2026-11-28T10:00:00Z"),
    });
    expect(r).toEqual({ issue: "fait", ok: TYPES_N, indisponibles: 0 });
    const v = store.get("gsc:apparences") as {
      types: Record<string, { etat: string; parDate: boolean; lignes: unknown[] }>;
      court?: unknown;
    };
    expect(v.types["web"]).toMatchObject({ etat: "ok", parDate: true });
    expect(v.types["web"]?.lignes).toHaveLength(1);
    expect(v.court).toBeDefined();
  });

  it("l'alerte part quand même sur un relevé issu du filtre (date+apparence refusés)", async () => {
    const { alertesApparences } = await import("../../alertes/detecteurs");
    const store = new Map<string, unknown>();
    const prisma = {
      contentGenConfig: {
        upsert: vi.fn(
          async ({ where, create }: { where: { key: string }; create: { value: unknown } }) => {
            store.set(where.key, create.value);
          },
        ),
      },
    } as unknown as DepsApparences["prisma"];
    const recherche = vi.fn(async (p: GscSearchAnalyticsParams): Promise<GscLotResultat> => {
      if (p.dimensions.length > 1) return { etat: "erreur", rows: [], complet: false };
      if (p.dimensions[0] === "searchAppearance") {
        return ok([{ keys: ["VIDEO"], clicks: 0, impressions: 1, ctr: 0, position: 1 }]);
      }
      if (p.dataState === "all") {
        // 7 jours de référence à 100, puis 3 jours à 0 (jour incomplet : 2026-11-28).
        const jours = ["19", "20", "21", "22", "23", "24", "25", "26", "27", "28"];
        return {
          etat: "ok",
          complet: true,
          premierJourIncomplet: "2026-11-28",
          rows: jours.map((j, i) => ({
            keys: [`2026-11-${j}`],
            clicks: 0,
            impressions: i >= 6 ? 0 : 100,
            ctr: 0,
            position: 1,
          })),
        };
      }
      return ok([]);
    });
    await tacheApparences({
      prisma,
      recherche,
      env,
      maintenant: () => new Date("2026-11-28T10:00:00Z"),
    });
    const v = store.get("gsc:apparences") as Parameters<typeof alertesApparences>[0];
    expect(alertesApparences(v).length).toBeGreaterThan(0);
  });
});

describe("les lecteurs ne lisent que web", () => {
  it.each([
    "opportunites/tache.ts",
    "actions/mesure-tache.ts",
    "rapport-donnees.ts",
    "recalcul.ts",
    "ecran/lecture.ts",
    "equipe/dossier.ts",
  ])("%s : jamais un typeRecherche autre que web", (f) => {
    const src = readFileSync(join(process.cwd(), "src/server/seo-pilotage", f), "utf8");
    const filtres = [...src.matchAll(/typeRecherche:\s*([^,}\n]+)/g)].map((m) => m[1]!.trim());
    expect(filtres.length).toBeGreaterThan(0);
    for (const x of filtres) expect(x === '"web"' || x === "TYPE_RECHERCHE").toBe(true);
    expect(src).not.toMatch(/TYPES_RECHERCHE|TYPES_SUPPLEMENTAIRES/);
  });
});
