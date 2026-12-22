// @vitest-environment node
/**
 * Audit CG 2026-12-16 — constats 3, 4, 8 et 10 (workers de publication).
 * Pas de migration, forme des jobs BullMQ inchangée.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { lirePlafondPublicationEnv } from "../plafond-publication-env";

const hoisted = vi.hoisted(() => ({
  processeur: null as null | ((job: unknown) => Promise<void>),
  signaler: vi.fn(),
  killSwitch: { active: false },
  recordFail: vi.fn(),
}));

vi.mock("bullmq", async (importOriginal) => {
  const orig = await importOriginal<typeof import("bullmq")>();
  return {
    ...orig,
    Worker: class {
      constructor(_q: string, p: (job: unknown) => Promise<void>) {
        hoisted.processeur = p;
      }
      on() {
        return this;
      }
    },
  };
});
vi.mock("@/lib/indexnow", () => ({ signalerAuxMoteurs: hoisted.signaler }));
vi.mock("@/server/actions/content-gen/_settings", () => ({
  readContentGenConfig: vi.fn(async () => hoisted.killSwitch),
}));
vi.mock("@/lib/redis", () => ({
  redis: { incr: vi.fn(async () => 1), expire: vi.fn(), del: vi.fn() },
}));
vi.mock("@/server/content-gen/shared/content-gen-alerts", () => ({
  alertIndexNowFailStreak: vi.fn(),
}));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));

const lire = (f: string) => readFileSync(join(__dirname, "..", f), "utf8");

describe("constat 10 — MAX_PUBLISH_PER_DAY", () => {
  it("rend l'entier, ou null si absent / vide / non numérique / nul", () => {
    expect(lirePlafondPublicationEnv("30")).toBe(30);
    expect(lirePlafondPublicationEnv(" 30 ")).toBe(30);
    for (const v of [undefined, "", "abc", "30abc", "NaN", "0", "-5", "1.5"]) {
      expect(lirePlafondPublicationEnv(v)).toBeNull();
    }
  });
  it("le worker n'utilise plus parseInt brut", () => {
    expect(lire("content-publish-worker.ts")).not.toMatch(/parseInt\(envCap/);
  });
});

describe("constat 4 — IndexNow : coupe-circuit et échecs", () => {
  beforeEach(() => {
    hoisted.signaler.mockReset();
    hoisted.killSwitch = { active: false };
    process.env["REDIS_URL"] = "redis://localhost:6379";
    process.env["INDEXNOW_KEY"] = "k".repeat(32);
    process.env["NEXT_PUBLIC_SITE_URL"] = "https://axion-ia.com";
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  const job = (extra: Record<string, unknown> = {}) => ({
    data: { urls: ["https://axion-ia.com/fr/blog/x"], origin: "content-gen" },
    opts: { attempts: 5 },
    attemptsMade: 0,
    token: "tok",
    moveToDelayed: vi.fn(async () => undefined),
    ...extra,
  });

  it("coupe-circuit actif : report 15 min + DelayedError, sans appel réseau", async () => {
    hoisted.killSwitch = { active: true };
    const { startIndexNowWorker } = await import("../content-indexnow-worker");
    startIndexNowWorker();
    const j = job();
    await expect(hoisted.processeur!(j)).rejects.toMatchObject({ name: "DelayedError" });
    expect(j.moveToDelayed).toHaveBeenCalledTimes(1);
    const [ts, token] = j.moveToDelayed.mock.calls[0] as unknown as [number, string];
    expect(ts - Date.now()).toBeGreaterThan(14 * 60_000);
    expect(token).toBe("tok");
    expect(hoisted.signaler).not.toHaveBeenCalled();
  });

  it("aucun endpoint n'accepte : l'erreur est relancée (BullMQ réessaie)", async () => {
    hoisted.signaler.mockResolvedValue({
      indexnow: { accepted: null, attempts: ["a"] },
      bing: null,
    });
    const { startIndexNowWorker } = await import("../content-indexnow-worker");
    startIndexNowWorker();
    await expect(hoisted.processeur!(job())).rejects.toThrow(/indexnow/);
  });

  it("exception réseau : relancée aussi", async () => {
    hoisted.signaler.mockRejectedValue(new Error("boom"));
    const { startIndexNowWorker } = await import("../content-indexnow-worker");
    startIndexNowWorker();
    await expect(hoisted.processeur!(job())).rejects.toThrow("boom");
  });
});

describe("constat 4 — les quatre workers reportent au lieu d'échouer", () => {
  it.each([
    "content-publish-worker.ts",
    "content-quality-improver-worker.ts",
    "content-fact-check-worker.ts",
    "content-indexnow-worker.ts",
  ])("%s utilise reporterPourCoupeCircuit, plus d'erreur kill_switch_active", (f) => {
    const src = lire(f);
    expect(src).toMatch(/reporterPourCoupeCircuit\(job\)/);
    expect(src).not.toMatch(/throw new Error\("kill_switch_active"\)/);
  });
  it("fact-check : une erreur Perplexity est relancée, plus de return muet", () => {
    const src = lire("content-fact-check-worker.ts");
    expect(src).not.toMatch(/Soft-fail : on garde factCheckScore null[^\n]*\n\s*return;/);
  });
});

describe("constat 8 — sorties de publication et garde anti-zombie", () => {
  it("quarantaine, complétude et doublon de slug retirent la fiche « approved »", () => {
    const src = lire("content-publish-worker.ts");
    expect(src).toMatch(/retirerFicheApprouvee\(reviewQueueId, "pending", `\[quarantaine/);
    expect(src).toMatch(
      /retirerFicheApprouvee\(\s*reviewQueueId,\s*"pending",\s*`\[porte de complétude/,
    );
    expect(src).toMatch(/retirerFicheApprouvee\(reviewQueueId, "rejected"/);
  });
  it("l'amélioration enfile par enqueuePublish, plus de queue.add direct", () => {
    const src = lire("content-quality-improver-worker.ts");
    expect(src).toMatch(/enqueuePublish\(review\.id, shouldPromoteTier1\)/);
    expect(src).not.toMatch(/publishQ\.add\(/);
  });
});

describe("constat 3 — effets d'après publication rejoués sur relance", () => {
  const src = lire("content-publish-worker.ts");
  it("la branche existingArticle rejoue les effets", () => {
    const i = src.indexOf("if (existingArticle) {");
    const bloc = src.slice(i, i + 2400);
    expect(bloc).toMatch(/effetsPostPublication\(existingArticle/);
  });
  it("la relance utilise le slug réel et ne rejoue les effets que d'un article published", () => {
    const i = src.indexOf("if (existingArticle) {");
    const bloc = src.slice(i, i + 2400);
    expect(bloc).toMatch(/existingArticle\.status !== "published"/);
    expect(bloc).toMatch(/existingArticle\.indexationTier, slugReel\)/);
  });
  it("la porte de complétude ne retient pas un article déjà en ligne", () => {
    expect(src).toMatch(/enforced && !forcee && existingArticle\?\.status !== "published"/);
  });
  it("le contrôle de slug pris ne bloque pas la relance du même article", () => {
    expect(src).toMatch(/if \(!refreshArticleId && !existingArticle\)/);
  });
  it("la revalidation passe avant l'indexation, et l'enfilement QA est protégé", () => {
    const i0 = src.indexOf("const effetsPostPublication");
    const corps = src.slice(i0);
    expect(corps.indexOf("revalidateContent(")).toBeLessThan(
      corps.indexOf("enqueueIndexingForTier1("),
    );
    expect(corps).toMatch(/try \{\s*await getQaExtractQueue\(\)/);
  });
});
