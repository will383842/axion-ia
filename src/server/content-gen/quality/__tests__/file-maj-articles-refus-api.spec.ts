/**
 * Mise à jour d'articles quand l'API refuse tout (429, 413) ou tombe en erreur (500, 529) : le compteur de la campagne n'expire
 * jamais et bloque à 30 $, il ne doit donc pas se remplir d'appels jamais facturés. Vraie file, vrai
 * dossier de preuves, vraie lecture de la réponse HTTP ; base, Redis, registre et réseau simulés.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  redis: new Map<string, string>(),
  articles: [] as Array<{ id: string; slug: string }>,
  solder: vi.fn(async () => undefined),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    article: {
      findMany: async (a: { select: Record<string, unknown> }) =>
        "faqJson" in a.select
          ? []
          : m.articles.map((x) => ({
              id: x.id,
              searchIntent: null,
              publishedAt: null,
              translations: [{ slug: x.slug, title: `Titre ${x.id}`, body: "<p>ancien</p>" }],
            })),
    },
    seoModification: { findFirst: async () => null },
  },
}));
vi.mock("@/lib/redis", () => {
  const plus = (k: string, n: number) => {
    const v = (Number(m.redis.get(k)) || 0) + n;
    m.redis.set(k, String(v));
    return v;
  };
  return {
    redis: {
      get: async (k: string) => m.redis.get(k) ?? null,
      set: async (k: string, v: string) => (m.redis.set(k, v), "OK"),
      incr: async (k: string) => plus(k, 1),
      incrbyfloat: async (k: string, n: number) => String(plus(k, n)),
      expire: async () => 1,
      mget: async (...k: string[]) => k.map(() => null),
    },
  };
});
vi.mock("@/server/notifications", () => ({ notify: vi.fn() }));
vi.mock("../../providers/blog-claude", () => ({
  MODELES: { court: "claude-sonnet-5-5" },
  assertPlafondsClaude: async () => ({
    model: "claude-sonnet-5-5",
    reservation: { id: "L1", cumulJourUsd: 0, cumulMoisBlogUsd: 0 },
    coutReserveUsd: 1.35,
  }),
  genererTexteBlogClaude: vi.fn(),
}));
vi.mock("../../providers/blog-claude-ledger", () => ({ solderReservation: m.solder }));
vi.mock("../../providers/job-porteur", () => ({
  creerJobPorteur: async () => ({ jobId: "j1", contentType: "blog_article" }),
}));
vi.mock("../doctrine-check", () => ({ checkDoctrine: vi.fn() }));
vi.mock("../refus-reecriture-io", () => ({
  articlesAvecRefus: async () => new Set(),
  consignerRefusReecriture: vi.fn(),
}));
vi.mock("../file-reecriture-cas-io", () => ({
  ecrireTexteSurPorteSureAvecMotif: vi.fn(),
  preparerHtmlReecrit: (html: string) => html,
  SECONDES_2_JOURS_FILE: 172_800,
}));

import { CAMPAGNE_MAJ, executerFileMajArticles } from "../file-maj-articles";
import { dependancesFileMaj } from "../file-maj-articles-io";

const COMPTEUR = `maj-articles:${CAMPAGNE_MAJ}:cout`;

async function passage(jour: string) {
  const slugs = m.articles.map((a) => a.slug);
  return executerFileMajArticles({
    ...dependancesFileMaj(new Date(`${jour}T10:00:00Z`)),
    env: {
      MAJ_ARTICLES_ACTIVE: "true",
      CONTENT_PORTE_QUALITE: "true",
      MAJ_ARTICLES_PAR_JOUR: "40",
      MAJ_ARTICLES_SLUGS: slugs.join(","),
    },
  });
}

beforeEach(() => {
  m.redis.clear();
  m.solder.mockClear();
  m.articles = Array.from({ length: 40 }, (_, i) => ({ id: `a${i}`, slug: `article-fictif-${i}` }));
  vi.stubEnv("ANTHROPIC_API_KEY", "cle-fictive-de-test");
  vi.stubEnv("ANTHROPIC_API_KEY_2", "");
  vi.stubEnv("ANTHROPIC_API_KEY_3", "");
  vi.stubEnv("CONTENU_PLAFOND_VERIFICATION_V1", undefined);
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const repondre = (statut: number) => {
  const appel = vi.fn(
    async () => new Response(JSON.stringify({ error: { message: "refus" } }), { status: statut }),
  );
  vi.stubGlobal("fetch", appel);
  return appel;
};

describe("40 articles, API qui refuse tout", () => {
  for (const reglage of [undefined, "true"]) {
    for (const statut of [429, 413]) {
      it(`HTTP ${statut}, réglage ${reglage ? "allumé" : "éteint"} : compteur à zéro, le lendemain repart`, async () => {
        vi.stubEnv("CONTENU_PLAFOND_VERIFICATION_V1", reglage);
        const appel = repondre(statut);
        const jour1 = await passage("2026-12-26");
        expect(jour1.resultats).toHaveLength(40);
        expect(Number(m.redis.get(COMPTEUR) ?? 0)).toBe(0);
        const jour2 = await passage("2026-12-27");
        expect(jour2.resultats).toHaveLength(40);
        expect(jour2.statut).toBe("termine");
        expect(appel).toHaveBeenCalledTimes(80);
        // Registre : soldé à zéro allumé, maximum gardé éteint (comme avant).
        expect(m.solder).toHaveBeenCalledTimes(reglage ? 80 : 0);
      });
    }
  }

  for (const reglage of [undefined, "true"]) {
    for (const statut of [500, 529]) {
      it(`HTTP ${statut}, réglage ${reglage ? "allumé" : "éteint"} : compteur à zéro, le lendemain repart, registre au maximum`, async () => {
        vi.stubEnv("CONTENU_PLAFOND_VERIFICATION_V1", reglage);
        const appel = repondre(statut);
        for (const jour of ["2026-12-26", "2026-12-27"]) {
          const r = await passage(jour);
          expect(r.resultats).toHaveLength(40);
          expect(r.statut).toBe("termine");
          expect(Number(m.redis.get(COMPTEUR) ?? 0)).toBe(0);
        }
        expect(appel).toHaveBeenCalledTimes(80);
        // Jamais soldée : la réservation maximale reste au registre du jour.
        expect(m.solder).not.toHaveBeenCalled();
      });
    }
  }

  it("réponse coupée et payée, puis 529 : seul le coût réel entre dans le compteur", async () => {
    vi.stubEnv("CONTENU_PLAFOND_VERIFICATION_V1", "true");
    m.articles = m.articles.slice(0, 1);
    let n = 0;
    vi.stubGlobal("fetch", async () =>
      n++ === 0
        ? new Response(
            JSON.stringify({
              content: [],
              stop_reason: "max_tokens",
              usage: { input_tokens: 100_000, output_tokens: 8000 },
            }),
          )
        : new Response("{}", { status: 529 }),
    );
    await passage("2026-12-26");
    expect(n).toBe(2);
    // Sonnet : 2 $ par million en entrée, 10 $ en sortie.
    expect(Number(m.redis.get(COMPTEUR))).toBeCloseTo(0.28);
  });

  it.each([
    ["coupure", async () => Promise.reject(new TypeError("fetch failed"))],
    ["délai dépassé", async () => Promise.reject(new DOMException("délai", "TimeoutError"))],
    ["réponse illisible", async () => new Response("<html>", { status: 200 })],
  ])("%s, réglage allumé : le montant réservé entre toujours dans le compteur", async (_nom, f) => {
    vi.stubEnv("CONTENU_PLAFOND_VERIFICATION_V1", "true");
    m.articles = m.articles.slice(0, 1);
    vi.stubGlobal("fetch", f);
    await passage("2026-12-26");
    expect(Number(m.redis.get(COMPTEUR))).toBeCloseTo(1.35);
  });
});
