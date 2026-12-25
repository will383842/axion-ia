import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  articles: vi.fn(),
  historique: vi.fn(),
  faq: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    articleTranslation: { findMany: m.articles },
    articleSlugHistory: { findMany: m.historique },
    fAQ: { findMany: m.faq },
  },
}));

import { enrichirPagesCitees } from "../pages-citees-io";
import { diagnostiquerJobPlan, type JobPlanVue } from "../reprise";
import { tickPlan365, type PortsPlan365 } from "../plan-365";
import type { SujetPlan365 } from "../types";

const job = (extra: Partial<JobPlanVue> = {}): JobPlanVue => ({
  id: "j1",
  idSujet: "C001",
  status: "cancelled",
  errorMessage: "plan365_doublon_publie: avant publication : d [page=article:mon-article]",
  retryCount: 0,
  ...extra,
});

beforeEach(() => {
  for (const f of Object.values(m)) f.mockReset();
  m.articles.mockResolvedValue([]);
  m.historique.mockResolvedValue([]);
  m.faq.mockResolvedValue([]);
});

describe("diagnostic : page citée retirée", () => {
  it("false : doublon_page_retiree, reprenable", () => {
    const d = diagnostiquerJobPlan(job({ pageCiteePubliee: false }));
    expect(d).toMatchObject({ reprenable: true, categorie: "doublon_page_retiree" });
  });
  it("true ou indéfini : écarté, non repris", () => {
    for (const j of [job({ pageCiteePubliee: true }), job()]) {
      const d = diagnostiquerJobPlan(j);
      expect(d).toMatchObject({ reprenable: false, categorie: "ecarte_precontrole" });
    }
  });
  it("retryCount 6 : essais épuisés", () => {
    const d = diagnostiquerJobPlan(job({ pageCiteePubliee: false, retryCount: 6 }));
    expect(d).toMatchObject({ reprenable: false, categorie: "essais_epuises" });
  });
  it("doublon en file ou règle de marque : jamais repris", () => {
    expect(
      diagnostiquerJobPlan(
        job({ pageCiteePubliee: false, errorMessage: "plan365_doublon_en_file: x" }),
      ).reprenable,
    ).toBe(false);
    expect(
      diagnostiquerJobPlan(
        job({ pageCiteePubliee: false, errorMessage: "plan365_regle_de_marque: x" }),
      ).reprenable,
    ).toBe(false);
  });
});

describe("enrichirPagesCitees", () => {
  it("article publié : true", async () => {
    m.articles.mockResolvedValue([{ slug: "mon-article" }]);
    const [r] = await enrichirPagesCitees([job()]);
    expect(r!.pageCiteePubliee).toBe(true);
    expect(m.articles.mock.calls[0]![0].where).toEqual({
      locale: "fr",
      slug: { in: ["mon-article"] },
      article: { status: "published" },
    });
  });
  it("absent sans historique : false", async () => {
    expect((await enrichirPagesCitees([job()]))[0]!.pageCiteePubliee).toBe(false);
  });
  it("absent mais dans l'historique de slugs : true", async () => {
    m.historique.mockResolvedValue([{ oldSlug: "mon-article" }]);
    expect((await enrichirPagesCitees([job()]))[0]!.pageCiteePubliee).toBe(true);
  });
  it("FAQ dépubliée : false ; FAQ publiée : true", async () => {
    const f = job({ errorMessage: "plan365_doublon_publie: x [page=faq:ma-faq]" });
    expect((await enrichirPagesCitees([f]))[0]!.pageCiteePubliee).toBe(false);
    m.faq.mockResolvedValue([{ slug: "ma-faq" }]);
    expect((await enrichirPagesCitees([f]))[0]!.pageCiteePubliee).toBe(true);
    expect(m.faq.mock.calls[1]![0].where).toEqual({
      status: "published",
      slug: { in: ["ma-faq"] },
    });
  });
  it("requête qui lève : jobs intacts", async () => {
    m.articles.mockRejectedValue(new Error("db"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const jobs = [job()];
    const r = await enrichirPagesCitees(jobs);
    expect(r).toBe(jobs);
    expect(r[0]).not.toHaveProperty("pageCiteePubliee");
    warn.mockRestore();
  });
  it("aucun repère : aucune requête, jobs rendus tels quels", async () => {
    const jobs = [
      job({ errorMessage: "plan365_doublon_publie: sans repère" }),
      job({ id: "j2", status: "failed", errorMessage: "x" }),
    ];
    expect(await enrichirPagesCitees(jobs)).toBe(jobs);
    expect(m.articles).not.toHaveBeenCalled();
    expect(m.historique).not.toHaveBeenCalled();
    expect(m.faq).not.toHaveBeenCalled();
  });
});

describe("tickPlan365 : reprise d'un sujet dont la page citée est retirée", () => {
  it("issue « repris »", async () => {
    const sujet: SujetPlan365 = {
      n: 1,
      jourCible: "2026-12-10",
      id: "C001",
      question: "Sujet de test ?",
      motCle: "mot test",
      intention: "information",
      modele: "guide",
      cta: "diagnostic",
      cible: "PME",
      secteurSlug: null,
      activiteSlug: null,
      titreDate: false,
    };
    const reprendreJob = vi.fn(async () => true);
    const p: PortsPlan365 = {
      env: { CONTENT_PLAN_365: "true" },
      maintenant: () => new Date("2026-12-10T10:00:00Z"),
      compterEnAttenteRelecture: async () => 0,
      compterFileRelectureTotale: async () => 0,
      compterPlanCreesDepuis: async () => 0,
      identifiantsDejaEnfiles: async () => new Set(["C001"]),
      prendreVerrouJour: async () => true,
      rendreVerrouJour: async () => undefined,
      articlesPublies: async () => [],
      ecarter: async () => undefined,
      enfiler: async () => "enfile",
      jobsPlanTermines: async () => [job({ pageCiteePubliee: false })],
      reprendreJob,
      remisEnJeu: async () => new Set(),
      budget: async () => "non_applicable",
      derniereSignatureAlerte: async () => null,
      alerter: async () => undefined,
      journal: () => undefined,
    };
    const r = await tickPlan365(p, [sujet], 3);
    expect(r.issue).toBe("repris");
    expect(reprendreJob).toHaveBeenCalledTimes(1);
  });
});
