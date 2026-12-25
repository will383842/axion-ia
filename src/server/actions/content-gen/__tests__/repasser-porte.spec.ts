import { beforeEach, describe, expect, it, vi } from "vitest";

const authMock = vi.fn();
const reviewFindUnique = vi.fn();
const verdictFindFirst = vi.fn();
const observer = vi.fn();
const activityLog = vi.fn();
const ecritures = vi.fn();

vi.mock("@/auth", () => ({ auth: () => authMock() }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => ({ allowed: true, count: 1, remaining: 59, resetAt: 0 })),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    reviewQueue: {
      findUnique: (a: unknown) => reviewFindUnique(a),
      update: (a: unknown) => ecritures(a),
      updateMany: (a: unknown) => ecritures(a),
    },
    contentGenJob: {
      update: (a: unknown) => ecritures(a),
      updateMany: (a: unknown) => ecritures(a),
    },
    contentQualityVerdict: { findFirst: (a: unknown) => verdictFindFirst(a) },
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/content-gen/porte-qualite-io", () => ({
  observerJobPorte: (...a: unknown[]) => observer(...a),
}));
vi.mock("@/server/content-gen/shared/activity-log", () => ({
  logActivity: (a: unknown) => activityLog(a),
}));

import { repasserPorte } from "../repasser-porte";

const TEXTE = { title: "T", body: "corps inchangé" };
const session = (role: string) => ({ user: { id: "u-1", email: "a@example.test", role } });
const fiche = (over: Record<string, unknown> = {}, jobStatus = "completed") => ({
  id: "rev-1",
  status: "pending",
  job: { id: "job-1", status: jobStatus, contentType: "article", outputJsonRaw: TEXTE },
  ...over,
});

describe("repasserPorte", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authMock.mockResolvedValue(session("super_admin"));
    reviewFindUnique.mockResolvedValue(fiche());
    verdictFindFirst.mockResolvedValue(null);
    observer.mockResolvedValue("ecrit");
  });

  it("refuse un non super_admin", async () => {
    authMock.mockResolvedValue(session("editor"));
    const r = await repasserPorte("rev-1").catch(() => ({ ok: false }));
    expect(r.ok).toBe(false);
    expect(observer).not.toHaveBeenCalled();
  });

  it("refuse une fiche non pending", async () => {
    reviewFindUnique.mockResolvedValue(fiche({ status: "approved" }));
    expect((await repasserPorte("rev-1")).ok).toBe(false);
    expect(observer).not.toHaveBeenCalled();
  });

  it("refuse un job en réécriture", async () => {
    reviewFindUnique.mockResolvedValue(fiche({}, "quality_improving"));
    const r = await repasserPorte("rev-1");
    expect(r.ok).toBe(false);
    expect(observer).not.toHaveBeenCalled();
  });

  it("refuse un double clic (verdict de moins de 60 s)", async () => {
    verdictFindFirst.mockResolvedValue({ createdAt: new Date(Date.now() - 5_000) });
    const r = await repasserPorte("rev-1");
    expect(r.ok).toBe(false);
    expect(observer).not.toHaveBeenCalled();
  });

  it("succès : observerJobPorte reçoit le texte inchangé, rien d'autre n'est écrit", async () => {
    verdictFindFirst.mockResolvedValue({ createdAt: new Date(Date.now() - 120_000) });
    const r = await repasserPorte("rev-1");
    expect(r).toEqual({ ok: true, message: "Porte repassée : nouveau verdict enregistré." });
    expect(observer).toHaveBeenCalledWith("job-1", "article", TEXTE);
    expect(ecritures).not.toHaveBeenCalled();
    expect(activityLog).toHaveBeenCalledTimes(1);
  });

  it("n'annonce pas de succès si aucun verdict n'est écrit", async () => {
    observer.mockResolvedValue("eteint");
    expect((await repasserPorte("rev-1")).ok).toBe(false);
  });
});
