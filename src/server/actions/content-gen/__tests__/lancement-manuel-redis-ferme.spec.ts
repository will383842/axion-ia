/**
 * Redis injoignable (port local fermé), avec le VRAI BullMQ : le lancement doit rendre un refus
 * en moins de 10 s et laisser le job `cancelled`, au lieu d'attendre sans fin.
 */
import net from "node:net";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const { createMock, findMock, updateManyMock } = vi.hoisted(() => ({
  createMock: vi.fn(),
  findMock: vi.fn(),
  updateManyMock: vi.fn(),
}));

vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    contentGenJob: {
      create: (a: unknown) => createMock(a),
      findUnique: (a: unknown) => findMock(a),
      updateMany: (a: unknown) => updateManyMock(a),
    },
  },
}));
vi.mock("@/server/content-gen/config-store", () => ({
  readKillSwitchFailSafe: async () => ({ active: false }),
}));

import { lancerGenerationManuelle } from "@/server/content-gen/queue/lancement-manuel";

/** Un port local libre, aussitôt refermé : plus personne n'écoute dessus. */
async function portFerme(): Promise<number> {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address() as net.AddressInfo;
      s.close(() => resolve(port));
    });
    s.on("error", reject);
  });
}

describe("lancement manuel — Redis injoignable (BullMQ réel)", () => {
  let port = 0;
  beforeAll(async () => {
    port = await portFerme();
  });
  beforeEach(() => {
    vi.clearAllMocks();
    process.env["REDIS_URL"] = `redis://127.0.0.1:${port}`;
    findMock.mockResolvedValue(null);
    createMock.mockResolvedValue({ id: "job1" });
    updateManyMock.mockResolvedValue({ count: 1 });
  });

  it("rend un refus en moins de 10 s et annule le job", async () => {
    const debut = Date.now();
    const r = await lancerGenerationManuelle({
      idempotencyKey: "cle-redis-ferme",
      donnees: { contentType: "blog_from_title", status: "queued" } as never,
      chargeFile: (jobId) => ({ contentGenJobId: jobId }),
    });
    expect(Date.now() - debut).toBeLessThan(10_000);
    expect(r.ok).toBe(false);
    expect(updateManyMock).toHaveBeenCalledWith({
      where: { id: "job1", status: "queued" },
      data: expect.objectContaining({ status: "cancelled" }),
    });
  }, 20_000);
});
