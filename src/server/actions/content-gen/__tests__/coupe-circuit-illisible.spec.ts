/**
 * Coupe-circuit illisible : la VRAIE `readKillSwitchFailSafe` (base qui rejette) doit faire
 * refuser le lancement avant toute création de job.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const { findConfigMock, createMock, findJobMock, addMock } = vi.hoisted(() => ({
  findConfigMock: vi.fn(),
  createMock: vi.fn(),
  findJobMock: vi.fn(),
  addMock: vi.fn(),
}));

vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    contentGenConfig: { findUnique: (a: unknown) => findConfigMock(a) },
    contentGenJob: {
      create: (a: unknown) => createMock(a),
      findUnique: (a: unknown) => findJobMock(a),
      updateMany: vi.fn(),
    },
  },
}));
vi.mock("bullmq", () => ({
  Queue: class {
    on = () => this;
    add = (...a: unknown[]) => addMock(...a);
    remove = async () => 0;
    close = async () => undefined;
  },
}));
vi.mock("../_auth", () => ({
  requireAdmin: async () => ({ userId: "u1", role: "admin" }),
}));

import { enqueueDirectGen } from "../enqueue";

describe("coupe-circuit illisible (vraie lecture fail-safe)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    process.env["REDIS_URL"] = "redis://redis.example:6379";
  });

  it("findUnique rejette : refus, aucun job créé, rien envoyé", async () => {
    findConfigMock.mockRejectedValue(new Error("connexion base perdue"));
    const r = await enqueueDirectGen({
      contentType: "blog_from_title",
      targetSearchIntent: "informational",
      title: "Réduire vos délais de paiement clients grâce à l’automatisation",
    });
    expect(findConfigMock).toHaveBeenCalledWith({ where: { key: "kill_switch" } });
    expect(r.ok).toBe(false);
    expect(!r.ok && r.message).toContain("coupe-circuit");
    expect(createMock).not.toHaveBeenCalled();
    expect(addMock).not.toHaveBeenCalled();
  });
});
