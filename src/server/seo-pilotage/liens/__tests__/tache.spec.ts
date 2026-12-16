import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { lireGrapheInterneReel } from "../sources";
import { analyserGraphe, tacheLiens, type SourcesLiens } from "../tache";

const CSV_PAGES_CIBLES = "Page cible,Liens entrants\nhttps://axion-ia.com/fr/a,12\n";

const sources = (o: Partial<SourcesLiens> = {}): SourcesLiens => ({
  lireGrapheInterne: async () => [
    { chemin: "/", liens: ["/a", "/b"] },
    { chemin: "/a", liens: ["/c", "https://externe.example/x"] },
    { chemin: "/b", liens: [] },
    { chemin: "/c", liens: [] },
    { chemin: "/seule", liens: ["/"] },
  ],
  lireCsv: async () => CSV_PAGES_CIBLES,
  lireLiensEntrantsBing: async () => [{ page: "/a", liens: 3 }],
  ...o,
});

describe("liens/tache — éteint par défaut", () => {
  beforeEach(() => {
    delete process.env.LIENS_PILOTAGE_ENABLED;
    process.env.BING_WMT_API_KEY = "cle-de-test";
  });
  afterEach(() => vi.restoreAllMocks());

  it("sans LIENS_PILOTAGE_ENABLED=true exact : saute, aucune source lue", async () => {
    const lire = vi.fn(async () => null);
    const r = await tacheLiens({
      sources: { lireGrapheInterne: lire, lireCsv: lire, lireLiensEntrantsBing: lire },
    });
    expect(r).toEqual({ issue: "saute", motif: "liens_eteint" });
    expect(lire).not.toHaveBeenCalled();
  });

  it("CSV absent → « indisponible », le reste est rendu", async () => {
    process.env.LIENS_PILOTAGE_ENABLED = "true";
    const r = await tacheLiens({ sources: sources({ lireCsv: async () => null }) });
    expect(r.issue).toBe("fait");
    if (r.issue === "fait") {
      expect(r.csv).toBe("indisponible");
      expect(r.bing).toBe("lu");
      expect(r.graphe).toBe("lu");
    }
  });

  it("clé Bing absente → « indisponible », sans appel Bing", async () => {
    process.env.LIENS_PILOTAGE_ENABLED = "true";
    delete process.env.BING_WMT_API_KEY;
    const bing = vi.fn(async () => [{ page: "/a", liens: 1 }]);
    const r = await tacheLiens({ sources: sources({ lireLiensEntrantsBing: bing }) });
    expect(bing).not.toHaveBeenCalled();
    expect(r.issue === "fait" && r.bing).toBe("indisponible");
  });

  it("CSV illisible ou de type inconnu → « indisponible »", async () => {
    process.env.LIENS_PILOTAGE_ENABLED = "true";
    const r = await tacheLiens({ sources: sources({ lireCsv: async () => "a,b\n1,2\n" }) });
    expect(r.issue === "fait" && r.csv).toBe("indisponible");
  });

  it("aucune URL externe dans les journaux ni dans le résultat", async () => {
    process.env.LIENS_PILOTAGE_ENABLED = "true";
    const espions = [
      vi.spyOn(console, "log").mockImplementation(() => {}),
      vi.spyOn(console, "warn").mockImplementation(() => {}),
      vi.spyOn(console, "error").mockImplementation(() => {}),
    ];
    const r = await tacheLiens({ sources: sources() });
    const tout = JSON.stringify([r, ...espions.map((e) => e.mock.calls)]);
    expect(tout).not.toMatch(/https?:\/\//);
    expect(tout).not.toContain("externe.example");
  });
});

describe("analyserGraphe", () => {
  it("compte orphelines (aucun lien entrant d'une autre page) et profondeur depuis « / »", () => {
    const g = analyserGraphe([
      { chemin: "/", liens: ["/a"] },
      { chemin: "/a", liens: ["/b"] },
      { chemin: "/b", liens: [] },
      { chemin: "/seule", liens: ["/"] },
    ]);
    expect(g.pages).toBe(4);
    expect(g.orphelines).toBe(1); // « /seule » ; « / » est la racine
    expect(g.inatteignables).toBe(1);
    expect(g.profondeurMax).toBe(2);
  });

  it("tolère les boucles et les auto-liens", () => {
    const g = analyserGraphe([
      { chemin: "/", liens: ["/a", "/"] },
      { chemin: "/a", liens: ["/b", "/a"] },
      { chemin: "/b", liens: ["/a", "/"] },
    ]);
    expect(g.pages).toBe(3);
    expect(g.orphelines).toBe(0);
    expect(g.profondeurMax).toBe(2);
  });

  it("graphe vide ou sans racine : pas d'erreur", () => {
    expect(analyserGraphe([]).pages).toBe(0);
    const g = analyserGraphe([{ chemin: "/x", liens: [] }]);
    expect(g.inatteignables).toBeNull();
    expect(g.profondeurMax).toBeNull();
  });

  it("graphe réel enraciné à /fr : sortie de lireGrapheInterneReel → analyserGraphe", async () => {
    const html: Record<string, string> = {
      "/fr": '<a href="/fr/a">a</a>',
      "/fr/a": '<a href="/fr/b">b</a>',
      "/fr/b": "",
    };
    const pages = await lireGrapheInterneReel({
      prisma: {
        siteRoute: {
          findMany: async () => [
            { pathRendered: "/fr" },
            { pathRendered: "/fr/a" },
            { pathRendered: "/fr/b" },
          ],
        },
      } as never,
      lireHtml: async (u) => html[new URL(u).pathname] ?? null,
      attendre: async () => {},
    });
    const g = analyserGraphe(pages ?? []);
    expect(g.inatteignables).toBe(0);
    expect(g.profondeurMax).toBe(2);
    expect(g.orphelines).toBe(0);
  });
});

describe("liens/tache — nits relecture 1c", () => {
  it("graphe vide → « indisponible » ; clé Bing lue via deps.env", async () => {
    const bing = vi.fn(async () => [{ page: "/a", liens: 1 }]);
    const r = await tacheLiens({
      sources: { ...sources(), lireGrapheInterne: async () => [], lireLiensEntrantsBing: bing },
      env: { LIENS_PILOTAGE_ENABLED: "true", BING_WMT_API_KEY: "k" },
    });
    expect(r.issue).toBe("fait");
    if (r.issue === "fait") {
      expect(r.graphe).toBe("indisponible");
      expect(r.bing).toBe("lu");
    }
    expect(bing).toHaveBeenCalled();
  });
});
