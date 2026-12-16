// Restauration d'une ancienne version d'un prompt content-gen.
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  auth: vi.fn(),
  histFind: vi.fn(),
  histFindMany: vi.fn(),
  tplFind: vi.fn(),
  tplUpdate: vi.fn(),
  record: vi.fn(async () => undefined),
  tx: vi.fn(),
  log: vi.fn(async () => undefined),
}));

vi.mock("@/auth", () => ({ auth: m.auth }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => ({ allowed: true, count: 1, remaining: 9, resetAt: 0 })),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    contentTemplateHistory: { findFirst: m.histFind, findMany: m.histFindMany },
    contentTemplate: { findUnique: m.tplFind, update: m.tplUpdate },
    $transaction: (fn: (tx: unknown) => Promise<unknown>) => m.tx(fn),
  },
}));
vi.mock("@/server/content-gen/template-history", () => ({ ecrireSnapshotTemplate: m.record }));
vi.mock("@/server/content-gen/shared/activity-log", () => ({ logActivity: m.log }));

import { restaurerVersionTemplate } from "../template-versions";

const ancienne = {
  id: "h1",
  templateId: "t1",
  version: 2,
  systemPrompt: "ancien système ".repeat(5),
  userPromptTemplate: "ancien utilisateur",
  outputSchemaZod: "z.object({})",
  model: "m-old",
  defaultTemperature: { toString: () => "0.40" },
  defaultMaxTokens: 4000,
};

beforeEach(() => {
  vi.clearAllMocks();
  m.auth.mockResolvedValue({ user: { id: "u1", email: "a@x.fr", role: "admin" } });
  m.histFind.mockResolvedValue(ancienne);
  m.tplFind.mockResolvedValue({
    id: "t1",
    version: 5,
    systemPrompt: "courant système ".repeat(5),
    userPromptTemplate: "courant",
    outputSchemaZod: "z.string()",
    defaultModel: "m-new",
    defaultTemperature: { toString: () => "0.70" },
    defaultMaxTokens: 8000,
  });
  m.tplUpdate.mockResolvedValue({ id: "t1" });
  m.tx.mockImplementation((fn: (tx: unknown) => Promise<unknown>) =>
    fn({ contentTemplate: { update: m.tplUpdate } }),
  );
});

describe("restaurerVersionTemplate", () => {
  it("refuse un éditeur (réservé aux administrateurs)", async () => {
    m.auth.mockResolvedValue({ user: { id: "u2", email: "e@x.fr", role: "editor" } });
    await expect(restaurerVersionTemplate("t1", "h1")).rejects.toThrow("forbidden");
    expect(m.tplUpdate).not.toHaveBeenCalled();
  });

  it("refuse sans session", async () => {
    m.auth.mockResolvedValue(null);
    await expect(restaurerVersionTemplate("t1", "h1")).rejects.toThrow("unauthorized");
  });

  it("refuse une version d'un autre modèle ou introuvable", async () => {
    m.histFind.mockResolvedValue(null);
    await expect(restaurerVersionTemplate("t1", "h1")).rejects.toThrow("version_introuvable");
    expect(m.tplUpdate).not.toHaveBeenCalled();
  });

  it("fige l'état courant, copie l'ancienne version en nouvelle version active, journalise", async () => {
    const r = await restaurerVersionTemplate("t1", "h1");
    expect(m.record).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ templateId: "t1", userPromptTemplate: "courant", changedBy: "u1" }),
    );
    const arg = m.tplUpdate.mock.calls[0]![0] as {
      where: { id: string };
      data: Record<string, unknown>;
    };
    expect(arg.where.id).toBe("t1");
    expect(arg.data).toMatchObject({
      systemPrompt: ancienne.systemPrompt,
      userPromptTemplate: "ancien utilisateur",
      outputSchemaZod: "z.object({})",
      defaultModel: "m-old",
      defaultTemperature: "0.40",
      defaultMaxTokens: 4000,
      isActive: true,
      version: 6,
    });
    expect(m.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "content-gen.template.restore",
        targetType: "ContentTemplate",
        changes: expect.objectContaining({
          templateId: "t1",
          versionRestauree: 2,
          nouvelleVersion: 6,
        }),
      }),
    );
    expect(r).toEqual({ templateId: "t1", nouvelleVersion: 6 });
  });

  it("historique en échec : la mise à jour n'a pas lieu (même transaction)", async () => {
    m.record.mockRejectedValueOnce(new Error("history down"));
    await expect(restaurerVersionTemplate("t1", "h1")).rejects.toThrow("history down");
    expect(m.tplUpdate).not.toHaveBeenCalled();
  });

  it("un journal d'activité en échec n'annule pas la restauration", async () => {
    m.log.mockRejectedValueOnce(new Error("log down"));
    await expect(restaurerVersionTemplate("t1", "h1")).resolves.toMatchObject({
      nouvelleVersion: 6,
    });
  });
});
