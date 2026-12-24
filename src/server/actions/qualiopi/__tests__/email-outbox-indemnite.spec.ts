// Lot L8-5 — l'approbation d'un e-mail qui annonce l'indemnité est refusée AVANT le
// verrou tant que la ligne n'est pas écrite.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  findUnique: vi.fn(),
  updateMany: vi.fn(),
  enqueue: vi.fn(),
  refus: vi.fn(),
}));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u-1", role: "super_admin" } }) }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: async () => ({ userId: "u-1", role: "super_admin" }),
  logQualiopiActivity: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/queue/queues", () => ({
  enqueueEmail: (...a: unknown[]) => h.enqueue(...a),
  sonderEnvoiOutboxAvecLien: vi.fn(async () => ({ dejaFait: false })),
}));
vi.mock("@/server/qualiopi/documents/signature/token-document", () => ({
  revoquerJetonPrecis: vi.fn(),
}));
vi.mock("@/server/qualiopi/documents/signature/lien-precedent", () => ({
  ligneDuLien: vi.fn().mockResolvedValue(null),
}));
vi.mock("@/server/qualiopi/formateurs-independants/paiement/garde-promesse-indemnite", () => ({
  refusPromesseIndemnite: (...a: unknown[]) => h.refus(...a),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    emailOutbox: {
      findUnique: (...a: unknown[]) => h.findUnique(...a),
      updateMany: (...a: unknown[]) => h.updateMany(...a),
    },
  },
}));

import { approuverEmailAction } from "@/server/actions/qualiopi/email-outbox";

const ID = "00000000-0000-4000-8000-000000000001";

beforeEach(() => {
  vi.clearAllMocks();
  h.findUnique.mockResolvedValue({
    id: ID,
    template: "formateur-formation-annulee",
    recipient: "x@exemple.test",
    locale: "fr",
    payload: { etape: 4 },
    sujet: "s",
    statut: "a_valider",
    clientId: null,
    entityType: "Trainer",
    entityId: "t-1",
    jobId: "formateur-formation-annulee-m",
    attachments: null,
  });
  h.updateMany.mockResolvedValue({ count: 1 });
  h.enqueue.mockResolvedValue({ enqueued: true });
});

describe("approuverEmailAction — indemnité d'annulation", () => {
  it("ligne non écrite : refus, rien n'est écrit ni envoyé", async () => {
    h.refus.mockResolvedValue("Écrivez d'abord l'indemnité.");
    expect(await approuverEmailAction({ id: ID })).toEqual({
      error: "Écrivez d'abord l'indemnité.",
    });
    expect(h.updateMany).not.toHaveBeenCalled();
    expect(h.enqueue).not.toHaveBeenCalled();
    expect(h.refus).toHaveBeenCalledWith(
      expect.objectContaining({ jobId: "formateur-formation-annulee-m" }),
    );
    expect(h.findUnique.mock.calls[0]![0].select.jobId).toBe(true);
  });

  it("ligne écrite : l'e-mail part", async () => {
    h.refus.mockResolvedValue(null);
    expect(await approuverEmailAction({ id: ID })).toEqual({ data: { id: ID, envoye: true } });
    expect(h.enqueue).toHaveBeenCalledTimes(1);
  });
});
