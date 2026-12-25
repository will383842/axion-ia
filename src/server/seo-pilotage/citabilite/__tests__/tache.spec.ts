import { describe, expect, it, vi } from "vitest";

import {
  CLE_CONFIG_CITABILITE,
  citabiliteActive,
  lireNotesCitabilite,
  lireNotesParPage,
  tacheCitabilite,
} from "../tache";

const HTML_BON = `<html><head><link rel="canonical" href="https://axion-ia.com/fr/page-a"></head>
<body><main><h1>Titre</h1><p>Un paragraphe.</p></main></body></html>`;

function faux(routes: string[] = ["/fr/page-a", "/fr/page-b"]) {
  const findMany = vi.fn().mockResolvedValue(routes.map((p) => ({ pathRendered: p })));
  const upsert = vi.fn().mockResolvedValue({});
  const panel = vi.fn().mockResolvedValue([]);
  return {
    findMany,
    upsert,
    panel,
    prisma: {
      siteRoute: { findMany },
      contentGenConfig: { upsert, findUnique: vi.fn().mockResolvedValue(null) },
      geoPanelReponse: { findMany: panel },
    } as never,
  };
}

const MAINTENANT = () => new Date("2026-12-07T09:00:00Z");

describe("tâche de citabilité (lot 9)", () => {
  it("éteinte par défaut : seul « true » exact l'allume, aucune lecture de base ni réseau", async () => {
    for (const v of [undefined, "1", "TRUE", " true", "yes"]) {
      const { prisma, findMany, upsert } = faux();
      const lireHtml = vi.fn();
      const r = await tacheCitabilite({
        prisma,
        lireHtml,
        maintenant: MAINTENANT,
        env: v === undefined ? {} : { CITABILITE_ENABLED: v },
      });
      expect(r).toEqual({ issue: "saute", motif: "citabilite_eteinte" });
      expect(findMany).not.toHaveBeenCalled();
      expect(lireHtml).not.toHaveBeenCalled();
      expect(upsert).not.toHaveBeenCalled();
    }
    expect(citabiliteActive({ CITABILITE_ENABLED: "true" })).toBe(true);
  });

  it("note chaque page indexable avec le calcul P12 et enregistre dans ContentGenConfig", async () => {
    const { prisma, findMany, upsert } = faux();
    const lireHtml = vi.fn().mockResolvedValue(HTML_BON);
    const r = await tacheCitabilite({
      prisma,
      lireHtml,
      maintenant: MAINTENANT,
      env: { CITABILITE_ENABLED: "true" },
    });
    expect(findMany.mock.calls[0]![0].where).toMatchObject({
      isIndexable: true,
      status: "live",
      visibility: "public",
      removedAt: null,
    });
    expect(lireHtml).toHaveBeenCalledWith("https://axion-ia.com/fr/page-a");
    expect(lireHtml).toHaveBeenCalledWith("https://axion-ia.com/fr/page-b");
    expect(r).toMatchObject({ issue: "fait", pages: 2, notees: 2, echecs: 0 });
    expect(upsert).toHaveBeenCalledTimes(1);
    const arg = upsert.mock.calls[0]![0];
    expect(arg.where).toEqual({ key: CLE_CONFIG_CITABILITE });
    const v = arg.update.value;
    expect(v.semaine).toBe("2026-12-07");
    expect(v.pages).toHaveLength(2);
    const a = v.pages.find((p: { chemin: string }) => p.chemin === "/fr/page-a");
    expect(a.score).toBeGreaterThanOrEqual(0);
    expect(a.score).toBeLessThanOrEqual(100);
    // page-a : canonique sur elle-même + sitemap = critère « indexable » (10 pts)
    expect(a.score).toBeGreaterThanOrEqual(10);
  });

  it("joint l'étalonnage sur 90 jours de panel ; panel illisible : notes gardées", async () => {
    const env = { CITABILITE_ENABLED: "true" };
    const lireHtml = async () => HTML_BON;
    const a = faux();
    await tacheCitabilite({ prisma: a.prisma, lireHtml, maintenant: MAINTENANT, env });
    expect(a.panel.mock.calls[0]![0].where.date.gte).toEqual(new Date("2026-09-08T09:00:00Z"));
    const v = a.upsert.mock.calls[0]![0].update.value;
    expect(v.etalonnage).toMatchObject({ etat: "insuffisant", pages: 2, pagesCitees: 0 });
    expect(v.pages[0].criteres).toContain("indexable");

    const b = faux();
    b.panel.mockRejectedValue(new Error("panne"));
    await tacheCitabilite({ prisma: b.prisma, lireHtml, maintenant: MAINTENANT, env });
    expect(b.upsert.mock.calls[0]![0].update.value.pages).toHaveLength(2);
    expect(b.upsert.mock.calls[0]![0].update.value.etalonnage).toBeUndefined();
  });

  it("une page illisible n'obtient jamais 0 : elle est comptée en échec et absente des notes", async () => {
    const { prisma, upsert } = faux();
    const lireHtml = vi
      .fn()
      .mockImplementation(async (u: string) => (u.endsWith("page-b") ? null : HTML_BON));
    const r = await tacheCitabilite({
      prisma,
      lireHtml,
      maintenant: MAINTENANT,
      env: { CITABILITE_ENABLED: "true" },
    });
    expect(r).toMatchObject({ issue: "fait", pages: 2, notees: 1, echecs: 1 });
    expect(upsert.mock.calls[0]![0].update.value.pages).toHaveLength(1);
  });

  it("si toutes les pages échouent, la tâche saute et n'écrase pas les notes précédentes", async () => {
    const { prisma, upsert } = faux();
    const r = await tacheCitabilite({
      prisma,
      lireHtml: async () => null,
      maintenant: MAINTENANT,
      env: { CITABILITE_ENABLED: "true" },
    });
    expect(r).toEqual({ issue: "saute", motif: "aucune_page_lue" });
    expect(upsert).not.toHaveBeenCalled();
  });

  it("aucune page indexable : saute", async () => {
    const { prisma } = faux([]);
    const r = await tacheCitabilite({
      prisma,
      lireHtml: async () => HTML_BON,
      maintenant: MAINTENANT,
      env: { CITABILITE_ENABLED: "true" },
    });
    expect(r).toEqual({ issue: "saute", motif: "aucune_page" });
  });

  it("lireNotesCitabilite : valeur absente ou illisible → null (jamais un zéro)", async () => {
    const lire = (value: unknown) =>
      lireNotesCitabilite({
        contentGenConfig: { findUnique: async () => (value === undefined ? null : { value }) },
      } as never);
    expect(await lire(undefined)).toBeNull();
    expect(await lire("x")).toBeNull();
    expect(await lire({ pages: "x" })).toBeNull();
    const ok = await lire({
      semaine: "2026-12-07",
      pages: [
        { chemin: "/fr/a", score: 40, penalites: [] },
        { chemin: "/fr/b", score: 80, penalites: ["fait-canon"] },
        { chemin: 3, score: "x" },
      ],
    });
    expect(ok?.pages.map((p) => p.chemin)).toEqual(["/fr/a", "/fr/b"]);
    expect(ok?.moyenne).toBe(60);
  });
});

describe("lireNotesParPage (liste des pages de l'onglet Google)", () => {
  it("UNE lecture, notes rangées par chemin normalisé ; jamais calculé ≠ illisible", async () => {
    const findUnique = vi.fn().mockResolvedValue({
      value: {
        semaine: "2026-12-21",
        calculeLe: "2026-12-21T10:37:00.000Z",
        pages: [
          { chemin: "/fr/Blog/A/", score: 40, penalites: [] },
          { chemin: "/fr", score: 80, penalites: [] },
        ],
      },
    });
    const prisma = { contentGenConfig: { findUnique } } as never;
    const r = await lireNotesParPage(prisma);
    if (r === null || r === "illisible") throw new Error("notes attendues");
    expect(r.calculeLe).toBe("2026-12-21");
    expect([...r.notes]).toEqual([
      ["/fr/blog/a", 40],
      ["/fr", 80],
    ]);
    expect(findUnique).toHaveBeenCalledTimes(1);
    findUnique.mockResolvedValue(null);
    expect(await lireNotesParPage(prisma)).toBeNull();
    findUnique.mockRejectedValue(new Error("panne"));
    expect(await lireNotesParPage(prisma)).toBe("illisible");
  });
});

describe("planification de la citabilité", () => {
  it("hebdomadaire (lundi), jamais sur la minute 0, programmée dans queues.ts", async () => {
    const { PATTERN_SEO_CITABILITE } = await import("../../planification");
    expect(PATTERN_SEO_CITABILITE).toBe("37 11 * * 1");
    const { readFileSync } = await import("node:fs");
    const src = readFileSync("src/server/queue/queues.ts", "utf8");
    expect(src).toMatch(/tache: "citabilite", pattern: PATTERN_SEO_CITABILITE/);
  });
});
