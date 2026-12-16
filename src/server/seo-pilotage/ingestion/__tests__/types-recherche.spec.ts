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
  it("« news » est le DERNIER type supplémentaire, sans dimension query", () => {
    expect(TYPES_SUPPLEMENTAIRES[TYPES_SUPPLEMENTAIRES.length - 1]).toBe("news");
  });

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
      "news",
      "video",
      "webMultimodal",
    ]);
  });

  it("Discover, News et Lens (webMultimodal) ne demandent jamais la dimension query", async () => {
    const { prisma } = creerFauxPrisma();
    const recherche = vi.fn(async () => ok());
    await tacheIngestionTypes({ prisma, recherche, env });
    for (const [p] of recherche.mock.calls as unknown as [GscSearchAnalyticsParams][]) {
      if (
        p.type === "discover" ||
        p.type === "googleNews" ||
        p.type === "webMultimodal" ||
        p.type === "news"
      ) {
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
    ).toEqual(["googleNews", "image", "news", "video", "webMultimodal"]);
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

  it("liste les apparences puis interroge par date avec un filtre ; 400 → indisponible pour ce type seul", async () => {
    const { prisma, store } = baseConfig();
    const appels: GscSearchAnalyticsParams[] = [];
    const recherche = vi.fn(async (p: GscSearchAnalyticsParams): Promise<GscLotResultat> => {
      appels.push(p);
      if (p.type === "video") return { etat: "erreur", rows: [], complet: false };
      // Vraie forme : searchAppearance seule renvoie une clé ; par date, une clé « date » seule.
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
      types: Record<
        string,
        { etat: string; parDate: boolean; lignes: Array<Record<string, unknown>> }
      >;
    };
    expect(v.types["video"]?.etat).toBe("indisponible");
    expect(v.types["web"]?.etat).toBe("ok");
    expect(v.types["web"]?.parDate).toBe(true);
    expect(v.types["web"]?.lignes).toEqual([
      { date: "2026-11-20", apparence: "AMP_BLUE_LINK", clics: 2, impressions: 9 },
    ]);
    // Jamais searchAppearance combinée à une autre dimension (l'API la refuse).
    expect(
      appels.every((p) => !p.dimensions.includes("searchAppearance") || p.dimensions.length === 1),
    ).toBe(true);
    const web = appels.filter((p) => p.type === "web");
    expect(web[0]!.dimensions).toEqual(["searchAppearance"]);
    expect(web[1]!.dimensions).toEqual(["date"]);
    expect(web[1]!.apparenceEquals).toBe("AMP_BLUE_LINK");
    const jours = (Date.parse(web[0]!.endDate) - Date.parse(web[0]!.startDate)) / 86_400_000;
    expect(jours).toBeLessThanOrEqual(90);
  });
});

describe("apparences : plafond de lignes", () => {
  function faux(
    rowsParDate: Array<{
      keys: string[];
      clicks: number;
      impressions: number;
      ctr: number;
      position: number;
    }>,
  ) {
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
      if (p.dimensions[0] === "searchAppearance") {
        return ok([{ keys: ["APP_0"], clicks: 1, impressions: 2, ctr: 0.5, position: 3 }]);
      }
      return ok(rowsParDate);
    });
    return { store, prisma, recherche };
  }

  it("au-delà du plafond, garde les jours les plus récents et le signale", async () => {
    const { LIGNES_MAX_PAR_TYPE } = await import("../apparences");
    const rows = Array.from({ length: LIGNES_MAX_PAR_TYPE + 50 }, (_, i) => ({
      keys: [
        new Date(Date.parse("2026-01-01T00:00:00Z") + i * 86_400_000).toISOString().slice(0, 10),
      ],
      clicks: 1,
      impressions: 2,
      ctr: 0.5,
      position: 3,
    }));
    const { store, prisma, recherche } = faux(rows);
    const r = await tacheApparences({
      prisma,
      recherche,
      env,
      maintenant: () => new Date("2026-11-27T10:00:00Z"),
    });
    expect(r).toMatchObject({ issue: "fait", tronques: expect.any(Number) });
    const v = store.get("gsc:apparences") as {
      types: Record<string, { tronque?: boolean; lignes: Array<{ date: string }> }>;
    };
    const web = v.types["web"]!;
    expect(web.tronque).toBe(true);
    expect(web.lignes).toHaveLength(LIGNES_MAX_PAR_TYPE);
    expect(web.lignes.some((l) => l.date === rows[rows.length - 1]!.keys[0])).toBe(true);
    expect(web.lignes.some((l) => l.date === rows[0]!.keys[0])).toBe(false);
  });
  it("sous le plafond : rien n'est signalé", async () => {
    const { store, prisma, recherche } = faux([
      { keys: ["2026-11-20"], clicks: 1, impressions: 2, ctr: 0.1, position: 1 },
    ]);
    const r = await tacheApparences({
      prisma,
      recherche,
      env,
      maintenant: () => new Date("2026-11-27T10:00:00Z"),
    });
    expect(r).toMatchObject({ tronques: 0 });
    expect(
      (store.get("gsc:apparences") as { types: Record<string, { tronque?: boolean }> }).types["web"]
        ?.tronque,
    ).toBeUndefined();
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
