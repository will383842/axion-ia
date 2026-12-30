/**
 * Une convocation approuvée depuis la corbeille se trace comme l'envoi automatique ; la copie à l'entreprise,
 * qui porte le même gabarit, non ; et rien n'est tracé si la mise en file n'a pas eu lieu.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const ID = "00000000-0000-4000-8000-000000000003";

const h = vi.hoisted(() => ({
  payload: {} as Record<string, unknown>,
  template: "qualiopi-convocation",
  enqueue: vi.fn(),
  tracer: vi.fn(),
}));

vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn(), captureMessage: vi.fn() }));
vi.mock("@/lib/telegram", () => ({ sendTelegram: vi.fn() }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u-1", role: "super_admin" } }) }));
vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: async () => ({ userId: "u-1", role: "super_admin" }),
  logQualiopiActivity: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: (...a: unknown[]) => h.enqueue(...a) }));
vi.mock("@/server/qualiopi/notifications/notifications-service", () => ({
  tracerConvocationApprouvee: (...a: unknown[]) => h.tracer(...a),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    emailOutbox: {
      findUnique: async () => ({
        id: ID,
        template: h.template,
        recipient: "destinataire@exemple.test",
        locale: "fr",
        payload: h.payload,
        sujet: "s",
        statut: "a_valider",
        clientId: null,
        entityType: "Enrollment",
        entityId: "e1",
        attachments: [{ filename: "c.pdf", r2Key: "documents/c.pdf" }],
      }),
      updateMany: async () => ({ count: 1 }),
    },
  },
}));

import { approuverEmailAction } from "@/server/actions/qualiopi/email-outbox";

beforeEach(() => {
  vi.clearAllMocks();
  h.template = "qualiopi-convocation";
  h.payload = { numeroSession: "AXI-SESS-2027-001" };
  h.enqueue.mockResolvedValue({ enqueued: true });
});

describe("convocation approuvée", () => {
  it("tracée une fois, avec ses pièces jointes, sans second envoi", async () => {
    await approuverEmailAction({ id: ID });
    expect(h.enqueue).toHaveBeenCalledTimes(1);
    expect(h.tracer).toHaveBeenCalledTimes(1);
    expect(h.tracer.mock.calls[0]![0]).toMatchObject({
      enrollmentId: "e1",
      numeroSession: "AXI-SESS-2027-001",
      r2Keys: ["documents/c.pdf"],
    });
  });

  it.each([
    ["la copie à l'entreprise", () => (h.payload = { copieEntreprise: true })],
    ["un autre gabarit", () => (h.template = "contact-confirmed")],
    ["une mise en file refusée", () => h.enqueue.mockResolvedValue({ enqueued: false })],
  ])("%s : rien", async (_cas, preparer) => {
    preparer();
    await approuverEmailAction({ id: ID });
    expect(h.tracer).not.toHaveBeenCalled();
  });
});
