// « Continuer cet article » : réservé à l'administrateur, une rallonge et une tâche par clic utile.
import { beforeEach, describe, expect, it, vi } from "vitest";

const MOTIF = "Budget de l'article atteint. Rien ne repart sans votre accord.";
const h = vi.hoisted(() => ({
  role: "admin",
  job: null as null | Record<string, unknown>,
  relance: vi.fn(async (_q: unknown, _j: unknown) => true),
  audit: vi.fn(async (_a: unknown) => undefined),
}));

vi.mock("@/auth", () => ({
  auth: async () => ({ user: { id: "u", email: "a@exemple.test", role: h.role } }),
}));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async () => ({ allowed: true, count: 1, remaining: 9, resetAt: 0 }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("bullmq", () => ({ Queue: class {}, UnrecoverableError: class extends Error {} }));
vi.mock("@/server/content-gen/recovery/backlog-recovery", () => ({
  requeueContentGenJob: h.relance,
}));
vi.mock("@/server/content-gen/shared/activity-log", () => ({ logActivity: h.audit }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    contentGenJob: {
      findUnique: async () => structuredClone(h.job),
      updateMany: async ({
        where,
        data,
      }: {
        where: {
          status: string;
          errorMessage: string | { startsWith: string };
          updatedAt?: Date;
        };
        data: Record<string, unknown>;
      }) => {
        const message = String(h.job!["errorMessage"]);
        const attendu = where.errorMessage;
        const ok =
          h.job!["status"] === where.status &&
          (typeof attendu === "string"
            ? message === attendu
            : message.startsWith(attendu.startsWith)) &&
          (where.updatedAt === undefined ||
            where.updatedAt.getTime() === (h.job!["updatedAt"] as Date).getTime());
        if (ok) Object.assign(h.job!, data);
        return { count: ok ? 1 : 0 };
      },
    },
  },
}));

import { accorderRallongeBudget } from "../jobs-rallonge";
import { peutContinuerArticle } from "@/server/content-gen/queue/budget-article";

beforeEach(() => {
  process.env["REDIS_URL"] = "redis://exemple.invalid:6379";
  h.role = "admin";
  h.relance.mockClear().mockResolvedValue(true);
  h.audit.mockClear();
  h.job = {
    id: "job-1",
    idempotencyKey: "k",
    status: "needs_review",
    contentType: "blog_article",
    targetSearchIntent: "informational",
    inputPayload: { plafondJobUsd: 3 },
    retryCount: 0,
    errorMessage: MOTIF,
    outputJsonRaw: null,
    createdBy: null,
    campaign: null,
    updatedAt: new Date(),
  };
});

describe("accorderRallongeBudget", () => {
  it("double clic : une seule rallonge et une seule tâche, inscrite au journal", async () => {
    const [a, b] = await Promise.all([
      accorderRallongeBudget("job-1"),
      accorderRallongeBudget("job-1"),
    ]);
    expect([a.ok, b.ok].sort()).toEqual([false, true]);
    expect(h.job!["inputPayload"]).toEqual({ plafondJobUsd: 6, rallongeBudgetUsd: 3 });
    expect(h.relance).toHaveBeenCalledTimes(1);
    expect(h.relance.mock.calls[0]![1]).toMatchObject({
      status: "needs_review",
      inputPayload: { rallongeBudgetUsd: 3 },
    });
    expect(h.audit).toHaveBeenCalledTimes(1);
  });

  it("appelant non administrateur : refusé, rien ne bouge", async () => {
    h.role = "editor";
    await expect(accorderRallongeBudget("job-1")).resolves.toMatchObject({ ok: false });
    h.role = "reader";
    await expect(accorderRallongeBudget("job-1")).rejects.toThrow("forbidden");
    expect(h.job!["inputPayload"]).toEqual({ plafondJobUsd: 3 });
    expect(h.relance).not.toHaveBeenCalled();
  });

  it("relance impossible : la rallonge est retirée", async () => {
    h.relance.mockResolvedValue(false);
    await expect(accorderRallongeBudget("job-1")).resolves.toMatchObject({ ok: false });
    expect(h.job).toMatchObject({ errorMessage: MOTIF, inputPayload: { plafondJobUsd: 3 } });
  });

  const prise = (ilYaMs: number) => ({
    errorMessage: "Rallonge accordée : relance en cours",
    inputPayload: { plafondJobUsd: 6, rallongeBudgetUsd: 3 },
    updatedAt: new Date(Date.now() - ilYaMs),
  });

  it("serveur arrêté avant la mise en file : reprise, une seule fois, sans rallonge de plus", async () => {
    Object.assign(h.job!, prise(10 * 60_000));
    expect(peutContinuerArticle(h.job as never)).toBe(true);
    const [a, b] = await Promise.all([
      accorderRallongeBudget("job-1"),
      accorderRallongeBudget("job-1"),
    ]);
    expect([a.ok, b.ok].sort()).toEqual([false, true]);
    expect(h.relance).toHaveBeenCalledTimes(1);
    expect(h.job!["inputPayload"]).toEqual({ plafondJobUsd: 6, rallongeBudgetUsd: 3 });
  });

  it("relance prise à l'instant : ni bouton ni seconde relance", async () => {
    Object.assign(h.job!, prise(1_000));
    expect(peutContinuerArticle(h.job as never)).toBe(false);
    await expect(accorderRallongeBudget("job-1")).resolves.toMatchObject({ ok: false });
    expect(h.relance).not.toHaveBeenCalled();
  });

  it("job qui n'attend pas de rallonge : refusé", async () => {
    h.job!["errorMessage"] = "autre chose";
    await expect(accorderRallongeBudget("job-1")).resolves.toMatchObject({ ok: false });
    expect(h.relance).not.toHaveBeenCalled();
  });
});
