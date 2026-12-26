/**
 * Rejeu d'une réponse à une demande : la reprise `failed` → `pending` est une
 * prise atomique (`updateMany` conditionnel). Aucun `update` sans condition.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

const authMock = vi.fn();
const enqueue = vi.fn();
const find = vi.fn();
const updateMany = vi.fn();
const update = vi.fn();

vi.mock("@/auth", () => ({ auth: () => authMock() }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: (...a: unknown[]) => enqueue(...a) }));
vi.mock("@/lib/email/templates", () => ({ renderEmailTemplate: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    submissionReply: {
      findUnique: (...a: unknown[]) => find(...a),
      updateMany: (...a: unknown[]) => updateMany(...a),
      update: (...a: unknown[]) => update(...a),
    },
  },
}));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), updateTag: vi.fn() }));
vi.mock("@/features/commercial-application/relances-lead-apporteur", () => ({
  annulerRelancesLeadApporteur: vi.fn(),
}));

import { retryFailedReplyAction } from "../reply-actions";
import { MOTIF_ISSUE_INCONNUE } from "@/lib/email/reponse-manuelle-etat";

function ligne(statut: string) {
  return {
    id: "r1",
    subject: "S",
    submissionId: "s1",
    deliveryStatus: statut,
    retryCount: 0,
    submission: { id: "s1", locale: "fr" },
  };
}

beforeEach(() => {
  authMock.mockReset().mockResolvedValue({ user: { id: "u1", role: "admin", name: "Fondateur" } });
  enqueue.mockReset().mockResolvedValue({ enqueued: true });
  find.mockReset();
  update.mockReset();
  updateMany.mockReset().mockResolvedValue({ count: 1 });
});

describe("retryFailedReplyAction — prise atomique", () => {
  it("🔴 A1 : deux rejeux simultanés, un seul passe", async () => {
    find.mockResolvedValue(ligne("failed"));
    // État partagé : la première prise trouve `failed`, la seconde non.
    let statut = "failed";
    updateMany.mockImplementation(async (arg: { where: { deliveryStatus: string } }) => {
      if (arg.where.deliveryStatus === statut) {
        statut = "pending";
        return { count: 1 };
      }
      return { count: 0 };
    });
    const [a, b] = await Promise.all([retryFailedReplyAction("r1"), retryFailedReplyAction("r1")]);
    expect([a, b]).toContainEqual({ ok: true });
    expect([a, b]).toContainEqual({ ok: false, error: "not_retryable" });
    expect(enqueue).toHaveBeenCalledTimes(1);
    expect(update).not.toHaveBeenCalled();
  });

  it("🔴 motif changé depuis la lecture (issue inconnue, même essai) : la prise ne la reprend pas", async () => {
    find.mockResolvedValue({
      ...ligne("failed"),
      errorMsg: "enqueue_failed (file d'envoi indisponible)",
    });
    // En base, la tâche annoncée en échec a fini en issue inconnue, sans toucher `retryCount`.
    updateMany.mockImplementation(async (a: { where: { errorMsg?: string | null } }) => ({
      count: a.where.errorMsg === undefined || a.where.errorMsg === MOTIF_ISSUE_INCONNUE ? 1 : 0,
    }));
    expect(await retryFailedReplyAction("r1")).toEqual({ ok: false, error: "not_retryable" });
    expect(enqueue).not.toHaveBeenCalled();
  });

  it("🔴 rejouée et de nouveau échouée depuis la lecture : la prise ne la reprend pas", async () => {
    find.mockResolvedValue(ligne("failed"));
    // En base, un autre rejeu a déjà avancé le compteur : la ligne est `failed`, essai 1.
    updateMany.mockImplementation(async (a: { where: { retryCount?: number } }) => ({
      count: a.where.retryCount === undefined || a.where.retryCount === 1 ? 1 : 0,
    }));
    expect(await retryFailedReplyAction("r1")).toEqual({ ok: false, error: "not_retryable" });
    expect(enqueue).not.toHaveBeenCalled();
  });

  it.each(["pending", "bounced"])(
    "A2 : ligne %s : refus, ni écriture ni mise en file",
    async (s) => {
      find.mockResolvedValue(ligne(s));
      expect(await retryFailedReplyAction("r1")).toEqual({ ok: false, error: "not_retryable" });
      expect(updateMany).not.toHaveBeenCalled();
      expect(update).not.toHaveBeenCalled();
      expect(enqueue).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["{ enqueued: false }", () => enqueue.mockResolvedValue({ enqueued: false })],
    ["une erreur levée", () => enqueue.mockRejectedValue(new Error("redis"))],
  ])(
    "A3 : la file échoue (%s) : retour en `failed` conditionnel à `pending`",
    async (_n, regler) => {
      find.mockResolvedValue(ligne("failed"));
      regler();
      expect(await retryFailedReplyAction("r1")).toEqual({ ok: false, error: "enqueue_failed" });
      expect(updateMany).toHaveBeenLastCalledWith(
        expect.objectContaining({
          where: { id: "r1", deliveryStatus: "pending" },
          data: expect.objectContaining({ deliveryStatus: "failed" }),
        }),
      );
      expect(update).not.toHaveBeenCalled();
    },
  );

  it("la prise date la dernière tentative : `failedAt` ne retombe pas sur le premier envoi", async () => {
    find.mockResolvedValue(ligne("failed"));
    await retryFailedReplyAction("r1");
    expect(updateMany.mock.calls[0]?.[0]).toMatchObject({
      data: { deliveryStatus: "pending", failedAt: expect.any(Date) },
    });
  });
});
