// @vitest-environment node
/**
 * Ancien fact-check sans clé Perplexity : aucun appel réseau, aucune relance,
 * contenu jamais marqué vérifié, statut du job (déjà publié) inchangé.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  generer: vi.fn(),
  articleUpdate: vi.fn(async () => ({})),
  jobUpdate: vi.fn(async () => ({})),
  claimCreate: vi.fn(async () => ({})),
  article: {
    id: "a1",
    isNews: false,
    translations: [{ id: "t1", slug: "s", body: "", bodyText: "" }],
  },
}));

vi.mock("bullmq", () => ({ Worker: class {}, Queue: class {} }));
vi.mock("../lib-pause-coupe-circuit", () => ({ reporterPourCoupeCircuit: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    article: { findUnique: vi.fn(async () => h.article), update: h.articleUpdate },
    contentGenJob: { findUnique: vi.fn(), update: h.jobUpdate },
    factCheckClaim: { createMany: h.claimCreate },
    articleTranslation: { update: vi.fn() },
  },
}));
vi.mock("@/server/content-gen/providers/provider-router", () => ({ generate: vi.fn() }));
vi.mock("@/server/content-gen/providers/perplexity", () => ({
  perplexityProvider: { generate: h.generer },
}));
vi.mock("@/server/actions/content-gen/_settings", () => ({
  readContentGenConfig: vi.fn(async () => ({ refuteScore: 50 })),
}));
vi.mock("@/server/content-gen/config-store", () => ({
  readKillSwitchFailSafe: vi.fn(async () => ({ active: false })),
}));
vi.mock("@/server/content-gen/quality/relecture-journee-ia", () => ({
  exigeRelectureHumaine: vi.fn(() => false),
}));
vi.mock("@/server/content-gen/shared/revalidate-content", () => ({ revalidateContent: vi.fn() }));
vi.mock("@/server/content-gen/porte-qualite", () => ({ controlerTexteHorsArticle: vi.fn() }));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));

let processeur: ((job: unknown) => Promise<void>) | null = null;

describe("fact-check sans clé Perplexity", () => {
  const cle = process.env["PERPLEXITY_API_KEY"];
  beforeEach(async () => {
    vi.clearAllMocks();
    vi.resetModules();
    vi.doMock("bullmq", () => ({
      Worker: class {
        constructor(_q: string, p: (job: unknown) => Promise<void>) {
          processeur = p;
        }
        on() {
          return this;
        }
      },
      Queue: class {},
    }));
    process.env["REDIS_URL"] = "redis://x";
    h.article.translations[0]!.body = "<p>Selon l'étude, 73 % des PME utilisent l'IA en 2025.</p>";
    h.article.translations[0]!.bodyText = "Selon l'étude, 73 % des PME utilisent l'IA en 2025.";
  });
  afterEach(() => {
    if (cle === undefined) delete process.env["PERPLEXITY_API_KEY"];
    else process.env["PERPLEXITY_API_KEY"] = cle;
  });

  it.each([undefined, "", "   "])(
    "clé %j : aucun appel, non vérifié, statut du job inchangé, pas d'échec",
    async (v) => {
      if (v === undefined) delete process.env["PERPLEXITY_API_KEY"];
      else process.env["PERPLEXITY_API_KEY"] = v;
      const avertissement = vi.spyOn(console, "warn").mockImplementation(() => undefined);
      const m = await import("../content-fact-check-worker");
      m.startFactCheckWorker();
      await expect(
        processeur!({ data: { articleId: "a1", contentGenJobId: "j1" } }),
      ).resolves.toBeUndefined();

      expect(h.generer).not.toHaveBeenCalled();
      // jamais marqué vérifié : aucun score écrit, aucun claim persisté
      expect(h.articleUpdate).not.toHaveBeenCalled();
      expect(h.claimCreate).not.toHaveBeenCalled();
      // le job est déjà publié : aucun update, donc ni statut ni errorMessage modifiés
      expect(h.jobUpdate).not.toHaveBeenCalled();
      expect(avertissement).toHaveBeenCalledTimes(1);
      expect(String(avertissement.mock.calls[0]?.[0])).toMatch(/clé Perplexity absente/);
    },
  );

  it("clé présente : Perplexity est bien appelé (comportement d'avant)", async () => {
    process.env["PERPLEXITY_API_KEY"] = "pplx-test";
    h.generer.mockResolvedValue({ output: '[{"id":1,"status":"validated"}]' });
    const m = await import("../content-fact-check-worker");
    m.startFactCheckWorker();
    await processeur!({ data: { articleId: "a1", contentGenJobId: "j1" } });
    expect(h.generer).toHaveBeenCalledTimes(1);
  });
});
