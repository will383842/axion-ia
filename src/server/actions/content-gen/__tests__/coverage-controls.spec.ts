/**
 * Sprint Campaign Controls (§ 25.2 v1.8 2026-05-22)
 *
 * 12 tests couvrant les 4 nouvelles capabilities :
 *   - cityProcessingMode
 *   - startDate / scheduled status
 *   - endDate validation
 *   - recurringSchedule validation + BullMQ repeatable
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

// ─── Mocks hoisted ────────────────────────────────────────────────────────────

const authMock = vi.fn();
const campaignCreateMock = vi.fn();
const campaignFindUniqueMock = vi.fn();
const campaignUpdateMock = vi.fn();
const campaignUpdateManyMock = vi.fn();
const activityLogCreateMock = vi.fn();
const revalidatePathMock = vi.fn();
const headersMock = vi.fn();
const queueAddMock = vi.fn();
const queueRemoveRepeatableMock = vi.fn();
const contentGenConfigUpsertMock = vi.fn(async (_a: unknown) => ({ key: "k" }));
const contexteMock = vi.fn();
const configFindUniqueMock = vi.fn();
const transactionMock = vi.fn();
const jobFindManyMock = vi.fn();
const queueGetJobMock = vi.fn();
let verrou: Promise<void> = Promise.resolve();

vi.mock("@/features/console-contenus/campagnes/lire-nouvelle", () => ({
  lireContexteNouvelle: async () => contexteMock(),
}));

vi.mock("@/auth", () => ({ auth: () => authMock() }));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    // Motif de pause, posé en SQL (vérifié contre une vraie base en intégration).
    $executeRaw: async () => 0,
    // Verrou consultatif simulé : les transactions passent une à la fois.
    $transaction: (fn: (tx: unknown) => Promise<unknown>) => transactionMock(fn),
    coverageCampaign: {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      create: (args: any) => campaignCreateMock(args),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      findUnique: (args: any) => campaignFindUniqueMock(args),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      update: (args: any) => campaignUpdateMock(args),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      updateMany: (args: any) => campaignUpdateManyMock(args),
    },
    contentGenConfig: {
      findUnique: vi.fn(async () => null),
      upsert: (args: unknown) => contentGenConfigUpsertMock(args),
    },
    contentGenAuditLog: {
      create: vi.fn(async () => ({ id: "audit-1" })),
    },
    activityLog: {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      create: (args: any) => activityLogCreateMock(args),
    },
    contentGenJob: {
      findMany: (args: unknown) => jobFindManyMock(args),
      updateMany: async () => ({ count: 0 }),
    },
  },
}));

vi.mock("next/cache", () => ({ revalidatePath: (p: string) => revalidatePathMock(p) }));
vi.mock("next/headers", () => ({ headers: () => headersMock() }));

vi.mock("bullmq", () => ({
  Queue: vi.fn().mockImplementation(() => ({
    getJob: (id: string) => queueGetJobMock(id),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    add: (...args: any[]) => queueAddMock(...args),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    removeRepeatable: (...args: any[]) => queueRemoveRepeatableMock(...args),
  })),
}));

vi.mock("@/server/content-gen/shared/activity-log", () => ({
  logActivity: vi.fn(async () => undefined),
}));

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => ({
    allowed: true,
    count: 1,
    remaining: 59,
    resetAt: Date.now() + 60_000,
  })),
}));

import {
  createCampaign,
  scheduleCampaign,
  extendCampaignDeadline,
  pauseCampaign,
  launchCampaign,
  resumeCampaign,
  incrementCampaignTarget,
  archiveCampaign,
  unarchiveCampaign,
} from "../coverage";

// ─── Fixtures ────────────────────────────────────────────────────────────────

const BASE_INPUT = {
  name: "Test Campaign",
  scope: "ville" as const,
  totalTargetCount: 100,
  typeDistribution: { landing_ville: 50, blog_from_keywords: 50 },
  audienceMix: { "PME:entreprise_privee": 100 },
};

const FUTURE_DATE = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // J+7
const PAST_DATE = new Date(Date.now() - 60_000); // 1 min dans le passé
const FAR_FUTURE = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // J+30

// ─── Helpers ────────────────────────────────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function getCreatedData(): Record<string, any> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const call = campaignCreateMock.mock.calls[0] as [{ data: Record<string, any> }];
  return call[0].data;
}

const contexteLarge = () => ({
  plafondGenerationJour: 1000,
  dejaUtiliseJour: 0,
  budgetJour: { valeur: 100_000, brideur: "test" },
});

async function transactionSimulee(fn: (tx: unknown) => Promise<unknown>): Promise<unknown> {
  const precedent = verrou;
  let liberer: () => void = () => undefined;
  verrou = new Promise<void>((r) => {
    liberer = r;
  });
  await precedent;
  try {
    return await fn({
      $executeRaw: async () => 1,
      contentGenJob: { count: async () => 0 },
      coverageCampaign: { findUnique: (a: unknown) => campaignFindUniqueMock(a) },
      contentGenConfig: { findUnique: (a: unknown) => configFindUniqueMock(a) },
    });
  } finally {
    liberer();
  }
}

// ─── Tests ────────────────────────────────────────────────────────────────────

beforeEach(() => {
  vi.clearAllMocks();
  // Force REDIS_URL pour que getContentGenQueue() instancie la Queue mockée.
  process.env.REDIS_URL = "redis://test.invalid:6379";
  authMock.mockResolvedValue({
    user: { id: "user-admin-1", email: "admin@axion-ia.com", role: "admin" },
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  campaignCreateMock.mockImplementation(async (args: any) => ({
    id: "campaign-new",
    ...args.data,
  }));
  campaignFindUniqueMock.mockResolvedValue({ recurringSchedule: null });
  campaignUpdateMock.mockResolvedValue({ id: "campaign-1" });
  campaignUpdateManyMock.mockResolvedValue({ count: 1 });
  contexteMock.mockImplementation(contexteLarge);
  configFindUniqueMock.mockResolvedValue(null);
  jobFindManyMock.mockResolvedValue([]);
  queueGetJobMock.mockResolvedValue(null);
  verrou = Promise.resolve();
  transactionMock.mockImplementation(transactionSimulee);
  headersMock.mockResolvedValue(new Headers());
  queueAddMock.mockResolvedValue({ id: "bull-job-1" });
  queueRemoveRepeatableMock.mockResolvedValue(undefined);
});

describe("createCampaign — cityProcessingMode", () => {
  it("stocke cityProcessingMode=sequential en DB quand fourni", async () => {
    await createCampaign({ ...BASE_INPUT, cityProcessingMode: "sequential" });
    const data = getCreatedData();
    expect(data.cityProcessingMode).toBe("sequential");
  });

  it("utilise parallel par défaut si cityProcessingMode absent", async () => {
    await createCampaign({ ...BASE_INPUT });
    const data = getCreatedData();
    expect(data.cityProcessingMode).toBe("parallel");
  });
});

describe("createCampaign — startDate", () => {
  it("startDate futur : brouillon, date conservée (rien n'est programmé)", async () => {
    await createCampaign({ ...BASE_INPUT, startDate: FUTURE_DATE });
    const data = getCreatedData();
    expect(data.status).toBe("draft");
    expect(data.startDate).toBe(FUTURE_DATE);
  });

  it("status=draft si startDate passé (no throw — démarrage immédiat)", async () => {
    // Ne doit pas throw, doit utiliser null (immédiat)
    await expect(createCampaign({ ...BASE_INPUT, startDate: PAST_DATE })).resolves.toBeDefined();
    const data = getCreatedData();
    expect(data.status).toBe("draft");
    expect(data.startDate).toBeNull();
  });

  it("status=draft si startDate absent", async () => {
    await createCampaign({ ...BASE_INPUT });
    const data = getCreatedData();
    expect(data.status).toBe("draft");
    expect(data.startDate).toBeNull();
  });
});

describe("createCampaign — endDate", () => {
  it("throw end_date_in_past si endDate est dans le passé", async () => {
    await expect(createCampaign({ ...BASE_INPUT, endDate: PAST_DATE })).rejects.toThrow(
      "end_date_in_past",
    );
  });

  it("accepte endDate futur sans erreur", async () => {
    await expect(createCampaign({ ...BASE_INPUT, endDate: FAR_FUTURE })).resolves.toBeDefined();
    const data = getCreatedData();
    expect(data.endDate).toBe(FAR_FUTURE);
  });
});

describe("createCampaign — recurringSchedule", () => {
  it("refuse une récurrence valide avec un message en français, sans rien créer", async () => {
    await expect(createCampaign({ ...BASE_INPUT, recurringSchedule: "0 9 * * 1" })).rejects.toThrow(
      /récurrence des campagnes n'est pas disponible/,
    );
    expect(campaignCreateMock).not.toHaveBeenCalled();
  });

  it("throw invalid_cron_expression si cron invalide", async () => {
    await expect(
      createCampaign({ ...BASE_INPUT, recurringSchedule: "not a cron" }),
    ).rejects.toThrow("invalid_cron_expression");
  });
});

describe("createCampaign — defaults cohérents sans nouveaux champs", () => {
  it("tous les nouveaux champs sont null/parallel si non fournis", async () => {
    await createCampaign({ ...BASE_INPUT });
    const data = getCreatedData();
    expect(data.cityProcessingMode).toBe("parallel");
    expect(data.startDate).toBeNull();
    expect(data.endDate).toBeNull();
    expect(data.recurringSchedule).toBeNull();
  });
});

describe("scheduleCampaign", () => {
  it("update status=scheduled + startDate", async () => {
    campaignFindUniqueMock.mockResolvedValue({ status: "draft" });
    expect(await scheduleCampaign("campaign-1", FUTURE_DATE)).toEqual({ ok: true });
    expect(campaignUpdateManyMock).toHaveBeenCalled();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const callArg: any = campaignUpdateManyMock.mock.calls[0]?.[0];
    expect(callArg?.where).toEqual({ id: "campaign-1", status: "draft", archivedAt: null });
    expect(callArg?.data?.status).toBe("scheduled");
    expect(callArg?.data?.startDate).toBe(FUTURE_DATE);
  });

  it("date de fin avant la date demandée : refusé, rien n'est programmé", async () => {
    campaignFindUniqueMock.mockResolvedValue({
      status: "draft",
      dailyArticles: 3,
      totalTargetCount: 9,
      generatedCount: 0,
      durationMode: "fixed",
      endDate: new Date(FUTURE_DATE.getTime() - 24 * 60 * 60 * 1000),
    });
    const r = await scheduleCampaign("campaign-1", FUTURE_DATE);
    expect(r.ok ? "" : r.message).toContain("tombe avant son début");
    expect(campaignUpdateManyMock).not.toHaveBeenCalled();
  });

  it("throw si startDate dans le passé", async () => {
    await expect(scheduleCampaign("campaign-1", PAST_DATE)).rejects.toThrow(
      "start_date_must_be_future",
    );
  });
});

describe("extendCampaignDeadline", () => {
  it("update endDate + logActivity SOC2", async () => {
    const { logActivity } = await import("@/server/content-gen/shared/activity-log");
    await extendCampaignDeadline("campaign-1", FAR_FUTURE);
    expect(campaignUpdateMock).toHaveBeenCalled();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const callArg: any = campaignUpdateMock.mock.calls[0]?.[0];
    expect(callArg?.data?.endDate).toBe(FAR_FUTURE);
    expect(logActivity).toHaveBeenCalled();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const logCalls = (logActivity as any).mock.calls as any[][];
    expect(logCalls[0]?.[0]?.action).toBe("content-gen.campaign.extend-deadline");
    expect(logCalls[0]?.[0]?.changes?.soc2).toBe("CAMPAIGN_DEADLINE_EXTENDED");
  });

  it("throw end_date_in_past si date passée", async () => {
    await expect(extendCampaignDeadline("campaign-1", PAST_DATE)).rejects.toThrow(
      "end_date_in_past",
    );
  });
});

describe("launchCampaign — plus de recurring-tick", () => {
  it("n'enfile aucun travail, même avec un recurringSchedule hérité", async () => {
    campaignFindUniqueMock.mockResolvedValue({
      recurringSchedule: "0 9 * * 1",
      status: "draft",
      startDate: null,
    });
    await launchCampaign("campaign-1", "draft");
    expect(queueAddMock).not.toHaveBeenCalled();
    expect(queueRemoveRepeatableMock).toHaveBeenCalledWith(
      "campaign-campaign-1-recurring",
      expect.objectContaining({ pattern: "0 9 * * 1" }),
      "campaign-campaign-1-recurring",
    );
  });

  it("ne touche pas à la file sans recurringSchedule", async () => {
    campaignFindUniqueMock.mockResolvedValue({
      recurringSchedule: null,
      status: "draft",
      startDate: null,
    });
    await launchCampaign("campaign-2", "draft");
    expect(queueAddMock).not.toHaveBeenCalled();
    expect(queueRemoveRepeatableMock).not.toHaveBeenCalled();
  });
});

describe("launchCampaign / resumeCampaign — date de début", () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function dernierUpdate(mock: typeof campaignUpdateManyMock): Record<string, any> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const calls = mock.mock.calls as any[][];
    return calls[calls.length - 1]![0];
  }
  const lastUpdateData = () => dernierUpdate(campaignUpdateManyMock).data;

  it("brouillon à date de début future : programmée (scheduled), sans startedAt", async () => {
    campaignFindUniqueMock.mockResolvedValue({
      recurringSchedule: null,
      status: "draft",
      startDate: FUTURE_DATE,
    });
    await launchCampaign("campaign-1", "draft");
    const { data, where } = dernierUpdate(campaignUpdateManyMock);
    expect(data.status).toBe("scheduled");
    expect(data.startedAt).toBeUndefined();
    expect(where).toEqual({ id: "campaign-1", status: "draft", archivedAt: null });
  });

  it("brouillon sans date de début : démarre tout de suite (running + startedAt)", async () => {
    campaignFindUniqueMock.mockResolvedValue({
      recurringSchedule: null,
      status: "draft",
      startDate: null,
    });
    await launchCampaign("campaign-1", "draft");
    const { data } = dernierUpdate(campaignUpdateManyMock);
    expect(data.status).toBe("running");
    expect(data.startedAt).toBeInstanceOf(Date);
  });

  it("campagne programmée montrée « programmée » : « Démarrer maintenant » la démarre", async () => {
    campaignFindUniqueMock.mockResolvedValue({
      recurringSchedule: null,
      status: "scheduled",
      startDate: FUTURE_DATE,
    });
    await launchCampaign("campaign-1", "scheduled");
    const { data, where } = dernierUpdate(campaignUpdateManyMock);
    expect(data.status).toBe("running");
    expect(data.startedAt).toBeInstanceOf(Date);
    expect(where).toEqual({ id: "campaign-1", status: "scheduled", archivedAt: null });
  });

  it("deux envois depuis « brouillon » : le second est refusé, la campagne reste programmée", async () => {
    // Lue deux fois : contrôle sous verrou, puis bascule.
    campaignFindUniqueMock.mockResolvedValueOnce({
      recurringSchedule: null,
      status: "draft",
      startDate: FUTURE_DATE,
    });
    campaignFindUniqueMock.mockResolvedValueOnce({
      recurringSchedule: null,
      status: "draft",
      startDate: FUTURE_DATE,
    });
    await launchCampaign("campaign-1", "draft");
    // Le premier envoi est passé : la base dit maintenant « programmée », l'écran périmé dit « brouillon ».
    // Lue deux fois : contrôle sous verrou, puis bascule.
    campaignFindUniqueMock.mockResolvedValueOnce({
      recurringSchedule: null,
      status: "scheduled",
      startDate: FUTURE_DATE,
    });
    campaignFindUniqueMock.mockResolvedValueOnce({
      recurringSchedule: null,
      status: "scheduled",
      startDate: FUTURE_DATE,
    });
    await expect(launchCampaign("campaign-1", "draft")).rejects.toThrow("campaign_changed");
    expect(campaignUpdateManyMock).toHaveBeenCalledTimes(1);
    expect(dernierUpdate(campaignUpdateManyMock).data.status).toBe("scheduled");
  });

  it("campagne annulée : jamais relancée, même si l'écran la montrait « programmée »", async () => {
    campaignFindUniqueMock.mockResolvedValue({
      recurringSchedule: null,
      status: "cancelled",
      startDate: FUTURE_DATE,
    });
    await expect(launchCampaign("campaign-1", "scheduled")).rejects.toThrow("campaign_changed");
    await expect(launchCampaign("campaign-1", "draft")).rejects.toThrow("campaign_changed");
    expect(campaignUpdateManyMock).not.toHaveBeenCalled();
    expect(campaignUpdateMock).not.toHaveBeenCalled();
  });

  it("écriture gardée : 0 ligne modifiée (course) → refus, aucun journal d'activité", async () => {
    campaignFindUniqueMock.mockResolvedValue({
      recurringSchedule: null,
      status: "scheduled",
      startDate: FUTURE_DATE,
    });
    campaignUpdateManyMock.mockResolvedValue({ count: 0 });
    await expect(launchCampaign("campaign-1", "scheduled")).rejects.toThrow("campaign_changed");
    expect(activityLogCreateMock).not.toHaveBeenCalled();
    expect(queueRemoveRepeatableMock).not.toHaveBeenCalled();
  });

  it("le journal d'activité garde le statut écrit", async () => {
    const { logActivity } = await import("@/server/content-gen/shared/activity-log");
    campaignFindUniqueMock.mockResolvedValue({
      recurringSchedule: null,
      status: "draft",
      startDate: FUTURE_DATE,
    });
    await launchCampaign("campaign-1", "draft");
    expect(logActivity).toHaveBeenLastCalledWith(
      expect.objectContaining({
        action: "content-gen.campaign.launch",
        changes: expect.objectContaining({ statut: "scheduled" }),
      }),
    );
  });

  it("reprise avec une date de début future et jamais démarrée : programmée (scheduled)", async () => {
    campaignFindUniqueMock.mockResolvedValue({
      pausedAt: null,
      status: "paused",
      startDate: FUTURE_DATE,
      startedAt: null,
    });
    await resumeCampaign("campaign-1");
    expect(lastUpdateData().status).toBe("scheduled");
  });

  it("reprise d'une campagne déjà démarrée (startedAt) : running, même si la date de début est future", async () => {
    campaignFindUniqueMock.mockResolvedValue({
      pausedAt: new Date(),
      status: "paused",
      startDate: FUTURE_DATE,
      startedAt: new Date(Date.now() - 3_600_000),
    });
    await resumeCampaign("campaign-1");
    expect(lastUpdateData().status).toBe("running");
  });

  it("reprise sans date future : running", async () => {
    campaignFindUniqueMock.mockResolvedValue({
      pausedAt: null,
      status: "paused",
      startDate: PAST_DATE,
      startedAt: null,
    });
    await resumeCampaign("campaign-1");
    expect(lastUpdateData().status).toBe("running");
  });
});

describe("pauseCampaign — recurringSchedule cleanup", () => {
  it("appelle removeRepeatable si campagne a recurringSchedule", async () => {
    campaignFindUniqueMock.mockResolvedValue({ recurringSchedule: "0 9 * * 1", status: "running" });
    await pauseCampaign("campaign-1");
    expect(queueRemoveRepeatableMock).toHaveBeenCalledWith(
      "campaign-campaign-1-recurring",
      expect.objectContaining({ pattern: "0 9 * * 1" }),
      "campaign-campaign-1-recurring",
    );
  });

  it("ne appelle PAS removeRepeatable si pas de recurringSchedule", async () => {
    campaignFindUniqueMock.mockResolvedValue({ recurringSchedule: null });
    await pauseCampaign("campaign-2");
    expect(queueRemoveRepeatableMock).not.toHaveBeenCalled();
  });
});

describe("lot F2 — resumeCampaign gardée sur le statut lu", () => {
  const paused = { pausedAt: null, startDate: null, startedAt: null, status: "paused" };

  it("écriture gardée : where = id + statut lu", async () => {
    campaignFindUniqueMock.mockResolvedValue(paused);
    expect(await resumeCampaign("campaign-1")).toEqual({ ok: true });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const arg: any = campaignUpdateManyMock.mock.calls.at(-1)![0];
    expect(arg.where).toEqual({ id: "campaign-1", status: "paused", archivedAt: null });
  });

  it("0 ligne modifiée (annulée entre-temps) : refus renvoyé, aucun journal", async () => {
    campaignFindUniqueMock.mockResolvedValue(paused);
    campaignUpdateManyMock.mockResolvedValue({ count: 0 });
    const r = await resumeCampaign("campaign-1");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toContain("Rechargez la page");
    expect(activityLogCreateMock).not.toHaveBeenCalled();
  });

  it("campagne introuvable : refus renvoyé", async () => {
    campaignFindUniqueMock.mockResolvedValue(null);
    expect(await resumeCampaign("campaign-1")).toEqual({
      ok: false,
      message: "Cette campagne n'existe plus.",
    });
    expect(campaignUpdateManyMock).not.toHaveBeenCalled();
  });
});

describe("pause / reprise : seulement depuis le bon statut, jamais d'exception", () => {
  it.each(["cancelled", "completed"])("pause d'une campagne lue %s : refus lisible", async (st) => {
    campaignFindUniqueMock.mockResolvedValue({ recurringSchedule: null, status: st });
    const r = await pauseCampaign("campaign-1");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toContain("Rechargez la page");
    expect(campaignUpdateManyMock).not.toHaveBeenCalled();
  });

  it.each(["cancelled", "completed"])(
    "reprise d'une campagne lue %s : refus lisible, aucune écriture ni historique",
    async (st) => {
      campaignFindUniqueMock.mockResolvedValue({
        pausedAt: new Date(),
        startDate: null,
        startedAt: null,
        status: st,
      });
      const r = await resumeCampaign("campaign-1");
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.message).toContain("Rechargez la page");
      expect(campaignUpdateManyMock).not.toHaveBeenCalled();
      expect(contentGenConfigUpsertMock).not.toHaveBeenCalled();
    },
  );

  it("garde échouée (0 ligne) : campaign_pause_history n'est pas écrite", async () => {
    campaignFindUniqueMock.mockResolvedValue({
      pausedAt: new Date(),
      startDate: null,
      startedAt: null,
      status: "paused",
    });
    campaignUpdateManyMock.mockResolvedValue({ count: 0 });
    expect((await resumeCampaign("campaign-1")).ok).toBe(false);
    expect(contentGenConfigUpsertMock).not.toHaveBeenCalled();
  });
});

type Reponse = { confirmee: boolean; montants: string };

describe("contrôle de budget sur toutes les voies", () => {
  const serre = () => ({
    plafondGenerationJour: 1000,
    dejaUtiliseJour: 0,
    budgetJour: { valeur: 2, brideur: "test" },
  });
  const campagne = (status: string, o: Record<string, unknown> = {}) => ({
    status,
    dailyArticles: 3,
    startDate: null,
    startedAt: null,
    pausedAt: null,
    recurringSchedule: null,
    archivedAt: null,
    totalTargetCount: 10,
    generatedCount: 0,
    durationMode: "fixed",
    ...o,
  });
  const voies = [
    ["launchCampaign", "draft", () => launchCampaign("campaign-1", "draft")],
    ["resumeCampaign", "paused", () => resumeCampaign("campaign-1")],
    ["scheduleCampaign", "draft", () => scheduleCampaign("campaign-1", FUTURE_DATE)],
  ] as const;

  const voiesConfirmees = [
    ["launchCampaign", "draft", (c?: Reponse) => launchCampaign("campaign-1", "draft", c)],
    ["resumeCampaign", "paused", (c?: Reponse) => resumeCampaign("campaign-1", c)],
    ["scheduleCampaign", "draft", (c?: Reponse) => scheduleCampaign("campaign-1", FUTURE_DATE, c)],
  ] as const;

  it.each(voiesConfirmees)(
    "budget dépassé : %s demande confirmation, puis agit avec la case",
    async (_n, st, agir) => {
      const { logActivity } = await import("@/server/content-gen/shared/activity-log");
      contexteMock.mockImplementation(serre);
      campaignFindUniqueMock.mockResolvedValue(campagne(st));
      const r = await agir();
      if (r.ok || !r.confirmation) throw new Error("confirmation attendue");
      expect(r.message).toContain("Je confirme cette dépense");
      const montants = r.confirmation.montants;
      expect((await agir({ confirmee: false, montants })).ok).toBe(false);
      expect((await agir({ confirmee: true, montants: "1|2|3|4" })).ok).toBe(false);
      expect(campaignUpdateManyMock).not.toHaveBeenCalled();
      expect(logActivity).not.toHaveBeenCalled();

      expect((await agir({ confirmee: true, montants })).ok).toBe(true);
      expect(campaignUpdateManyMock).toHaveBeenCalledTimes(1);
      expect(logActivity).toHaveBeenCalledWith(
        expect.objectContaining({
          changes: expect.objectContaining({
            confirmationDepense: expect.objectContaining({ maxUsd: 30, resteJourUsd: 2 }),
          }),
        }),
      );
    },
  );

  it.each(voiesConfirmees)("rôle refusé même avec la case : %s", async (_n, st, agir) => {
    contexteMock.mockImplementation(serre);
    campaignFindUniqueMock.mockResolvedValue(campagne(st));
    authMock.mockResolvedValue({ user: { id: "u9", role: "reader" } });
    await expect(agir({ confirmee: true, montants: "1|2|3|4" })).rejects.toThrow();
    expect(campaignUpdateManyMock).not.toHaveBeenCalled();
  });

  it.each(voies)("campagne archivée : %s refuse", async (_n, st, agir) => {
    campaignFindUniqueMock.mockResolvedValue(campagne(st, { archivedAt: new Date() }));
    expect(await agir()).toEqual({
      ok: false,
      message: "Cette campagne est archivée : elle ne peut plus être lancée.",
    });
    expect(campaignUpdateManyMock).not.toHaveBeenCalled();
  });

  it.each(["cancelled", "completed", "running"])("scheduleCampaign sur %s : refus", async (st) => {
    campaignFindUniqueMock.mockResolvedValue(campagne(st));
    expect(await scheduleCampaign("campaign-1", FUTURE_DATE)).toEqual({
      ok: false,
      message: "Seul un brouillon ou une campagne programmée peut recevoir une date de démarrage.",
    });
    expect(campaignUpdateManyMock).not.toHaveBeenCalled();
  });

  it("reprise au rythme réduit : même écriture, deux rythmes au journal, dit à l'écran", async () => {
    const { logActivity } = await import("@/server/content-gen/shared/activity-log");
    contexteMock.mockImplementation(() => ({
      ...serre(),
      plafondGenerationJour: 5,
      budgetJour: { valeur: 1000, brideur: "t" },
    }));
    campaignFindUniqueMock.mockResolvedValue(campagne("paused", { dailyArticles: 10 }));
    expect(await resumeCampaign("campaign-1")).toEqual({
      ok: true,
      message: "Reprise à 5 articles par jour au lieu de 10, pour tenir dans le plafond commun.",
    });
    expect(campaignUpdateManyMock).toHaveBeenCalledTimes(1);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((campaignUpdateManyMock.mock.calls[0] as any[])[0].data.dailyArticles).toBe(5);
    expect(logActivity).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "content-gen.campaign.resume",
        changes: expect.objectContaining({ rythmeDemande: 10, rythmeReel: 5 }),
      }),
    );
  });

  it("launchCampaign ne réduit jamais le rythme : au-dessus du plafond commun, il refuse", async () => {
    contexteMock.mockImplementation(() => ({ ...serre(), plafondGenerationJour: 5 }));
    campaignFindUniqueMock.mockResolvedValue(campagne("draft", { dailyArticles: 10 }));
    expect((await launchCampaign("campaign-1", "draft")).ok).toBe(false);
    expect(campaignUpdateManyMock).not.toHaveBeenCalled();
  });

  it("deux lancements simultanés avec de la place pour un seul : un accepté, un refusé", async () => {
    let engage = 0;
    contexteMock.mockImplementation(() => ({
      plafondGenerationJour: 3,
      dejaUtiliseJour: engage,
      budgetJour: { valeur: 100, brideur: "t" },
    }));
    campaignFindUniqueMock.mockResolvedValue(campagne("draft"));
    campaignUpdateManyMock.mockImplementation(async () => {
      await new Promise((r) => setTimeout(r, 5));
      engage += 3;
      return { count: 1 };
    });
    const r = await Promise.all([
      launchCampaign("campaign-a", "draft"),
      launchCampaign("campaign-b", "draft"),
    ]);
    expect(r.filter((x) => x.ok)).toHaveLength(1);
    expect(campaignUpdateManyMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["lancement", "draft", "content-gen.campaign.launch", () => launchCampaign("c1", "draft")],
    ["reprise", "paused", "content-gen.campaign.resume", () => resumeCampaign("c1")],
  ])(
    "%s : la transaction expire après la bascule = succès, journal écrit une fois",
    async (_n, st, action, agir) => {
      const { logActivity } = await import("@/server/content-gen/shared/activity-log");
      campaignFindUniqueMock.mockResolvedValue(campagne(st));
      transactionMock.mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) => {
        await transactionSimulee(fn);
        throw new Error("Transaction already closed");
      });
      expect(await agir()).toMatchObject({ ok: true });
      expect(logActivity).toHaveBeenCalledTimes(1);
      expect(logActivity).toHaveBeenCalledWith(expect.objectContaining({ action }));
    },
  );
});

describe("relectures du 28/12 : statut avant budget, archivée, file hors transaction", () => {
  const plein = () => ({
    plafondGenerationJour: 3,
    dejaUtiliseJour: 3,
    budgetJour: { valeur: 100, brideur: "t" },
  });
  const brouillon = {
    status: "draft",
    dailyArticles: 3,
    startDate: null,
    recurringSchedule: null as string | null,
    archivedAt: null,
  };

  it("launchCampaign sur une campagne annulée entre-temps, plafond épuisé : « la campagne a changé »", async () => {
    contexteMock.mockImplementation(plein);
    // Annulée : son rythme ne se retranche pas, le plafond est bien épuisé pour elle.
    campaignFindUniqueMock.mockResolvedValue({ ...brouillon, status: "cancelled" });
    await expect(launchCampaign("campaign-1", "draft")).rejects.toThrow("campaign_changed");
  });

  it("scheduleCampaign sur une campagne en cours, plafond épuisé : refus de statut", async () => {
    contexteMock.mockImplementation(plein);
    campaignFindUniqueMock.mockResolvedValue({ ...brouillon, status: "running" });
    const r = await scheduleCampaign("campaign-1", FUTURE_DATE);
    expect(r.ok ? "" : r.message).toContain("Seul un brouillon");
  });

  it("scheduleCampaign : écriture gardée sur une campagne non archivée", async () => {
    campaignFindUniqueMock.mockResolvedValue(brouillon);
    await scheduleCampaign("campaign-1", FUTURE_DATE);
    expect(campaignUpdateManyMock).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "campaign-1", status: "draft", archivedAt: null } }),
    );
  });

  it("launchCampaign : l'ancien répétable est retiré APRÈS la transaction", async () => {
    const ordre: string[] = [];
    transactionMock.mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) => {
      const r = await transactionSimulee(fn);
      ordre.push("transaction fermée");
      return r;
    });
    queueRemoveRepeatableMock.mockImplementation(async () => {
      ordre.push("file");
    });
    campaignFindUniqueMock.mockResolvedValue({ ...brouillon, recurringSchedule: "0 9 * * 1" });
    await launchCampaign("campaign-1", "draft");
    expect(ordre).toEqual(["transaction fermée", "file"]);
  });
});

describe("campagne à titres : contrôle au lancement, à la reprise, et total figé", () => {
  const titres = {
    value: {
      version: 1,
      offre: "Journée IA",
      titres: ["Journée IA : un sujet de travail très concret numéro un"],
    },
  };
  const campagne = {
    status: "draft",
    dailyArticles: 1,
    startDate: null,
    recurringSchedule: null,
    archivedAt: null,
    contentTypeWeights: { blog_from_title: 100 },
    durationMode: "fixed",
    totalTargetCount: 3,
  };
  // La clé existe mais le total ne suit pas la liste : lancement refusé.
  const message = "Cette campagne n'a pas de liste de titres valide";

  it("launchCampaign refuse, rien n'est écrit", async () => {
    configFindUniqueMock.mockResolvedValue(titres);
    campaignFindUniqueMock.mockResolvedValue(campagne);
    const r = await launchCampaign("campaign-1", "draft");
    expect(r.ok ? "" : r.message).toContain(message);
    expect(campaignUpdateManyMock).not.toHaveBeenCalled();
  });

  it("resumeCampaign refuse, rien n'est écrit", async () => {
    configFindUniqueMock.mockResolvedValue(titres);
    campaignFindUniqueMock.mockResolvedValue({ ...campagne, status: "paused" });
    const r = await resumeCampaign("campaign-1");
    expect(r.ok ? "" : r.message).toContain("créez une nouvelle campagne");
    expect(campaignUpdateManyMock).not.toHaveBeenCalled();
  });

  it("blog_from_title sans clé : se lance comme avant", async () => {
    campaignFindUniqueMock.mockResolvedValue(campagne);
    expect(await launchCampaign("campaign-1", "draft")).toEqual({ ok: true });
  });

  it("incrementCampaignTarget refuse sur une campagne à titres", async () => {
    // La lecture hors transaction passe par le mock global, qui dit « pas de clé » : on la remplace.
    const { prisma } = await import("@/lib/prisma");
    vi.mocked(prisma.contentGenConfig.findUnique).mockResolvedValueOnce(titres as never);
    campaignFindUniqueMock.mockResolvedValue({ ...campagne, status: "running" });
    await expect(incrementCampaignTarget("campaign-1", 5)).rejects.toThrow("campaign_titres_fixes");
    expect(campaignUpdateMock).not.toHaveBeenCalled();
    expect(campaignUpdateManyMock).not.toHaveBeenCalled();
  });
});

describe("archivage : une campagne archivée ne reste pas active", () => {
  it("archiver : running et scheduled passent en pause dans la même écriture", async () => {
    await archiveCampaign("campaign-1");
    expect(campaignUpdateManyMock).toHaveBeenCalledWith({
      where: { id: "campaign-1", status: { in: ["running", "scheduled"] } },
      data: { archivedAt: expect.any(Date), status: "paused", pausedAt: expect.any(Date) },
    });
    expect(campaignUpdateMock).not.toHaveBeenCalled();
  });

  it("archiver un brouillon ou une campagne terminée : statut inchangé, écriture gardée", async () => {
    campaignUpdateManyMock.mockResolvedValueOnce({ count: 0 });
    await archiveCampaign("campaign-1");
    expect(campaignUpdateManyMock).toHaveBeenLastCalledWith({
      where: { id: "campaign-1", status: { notIn: ["running", "scheduled"] } },
      data: { archivedAt: expect.any(Date) },
    });
    expect(campaignUpdateMock).not.toHaveBeenCalled();
    expect(jobFindManyMock).not.toHaveBeenCalled();
  });

  it("M1 : archiver une campagne en cours retire ses articles en file, comme la pause", async () => {
    const retirer = vi.fn(async () => undefined);
    campaignFindUniqueMock.mockResolvedValue({ status: "running", recurringSchedule: "0 9 * * 1" });
    jobFindManyMock.mockResolvedValue([{ id: "j1" }]);
    queueGetJobMock.mockResolvedValue({ getState: async () => "waiting", remove: retirer });
    await archiveCampaign("campaign-1");
    expect(jobFindManyMock).toHaveBeenCalledWith(
      expect.objectContaining({ where: { campaignId: "campaign-1", status: "queued" } }),
    );
    expect(queueGetJobMock).toHaveBeenCalledWith("gen-j1");
    expect(retirer).toHaveBeenCalledTimes(1);
    expect(queueRemoveRepeatableMock).toHaveBeenCalledTimes(1);
  });

  it("M2 : la campagne démarre entre les deux écritures : elle est quand même mise en pause", async () => {
    campaignUpdateManyMock
      .mockResolvedValueOnce({ count: 0 })
      .mockResolvedValueOnce({ count: 0 })
      .mockResolvedValueOnce({ count: 1 });
    await archiveCampaign("campaign-1");
    expect(campaignUpdateManyMock).toHaveBeenCalledTimes(3);
    expect(campaignUpdateManyMock.mock.calls[2]![0].data).toMatchObject({ status: "paused" });
    expect(campaignUpdateMock).not.toHaveBeenCalled();
    expect(jobFindManyMock).toHaveBeenCalledTimes(1);
  });

  it("M2 : nombre d'essais borné, puis erreur", async () => {
    campaignUpdateManyMock.mockResolvedValue({ count: 0 });
    await expect(archiveCampaign("campaign-1")).rejects.toThrow("campaign_changed");
    expect(campaignUpdateManyMock).toHaveBeenCalledTimes(6);
  });

  it("désarchiver une ancienne campagne restée active : remise en pause", async () => {
    await unarchiveCampaign("campaign-1");
    expect(campaignUpdateManyMock).toHaveBeenCalledWith({
      where: {
        id: "campaign-1",
        status: { in: ["running", "scheduled"] },
        archivedAt: { not: null },
      },
      data: { archivedAt: null, status: "paused", pausedAt: expect.any(Date) },
    });
    expect(campaignUpdateMock).not.toHaveBeenCalled();
  });

  it("désarchiver les autres : statut inchangé", async () => {
    campaignUpdateManyMock.mockResolvedValue({ count: 0 });
    await unarchiveCampaign("campaign-1");
    expect(campaignUpdateMock).toHaveBeenCalledWith({
      where: { id: "campaign-1" },
      data: { archivedAt: null },
    });
  });
});
