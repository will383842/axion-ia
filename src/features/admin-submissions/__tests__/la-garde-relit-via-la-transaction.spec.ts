/**
 * La garde de l'effacement et de la corbeille relit les faits avec `tx` (sous verrou), jamais avec
 * le client global : deux clients DISTINCTS, le global ment (« aucun dossier »), `tx` dit la vérité.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const del = vi.fn();
const maj = vi.fn();
const dossierGlobal = vi.fn();
const dossierTx = vi.fn();

// La trace durable est jugée sur Postgres (`tests/integration/emails-manuels/trace-durable.spec.ts`).
vi.mock("@/server/email-manuel/trace-effacement", () => ({
  preparerTrace: async () => [],
  preparerTraces: async () => [],
  ecrireTrace: async () => {},
  operationsTrace: () => [],
}));
vi.mock("@/lib/prisma", () => {
  const faits = (dossier: () => unknown) => ({
    apporteurReseau: { findFirst: () => Promise.resolve(dossier()) },
    calendlyEvent: { count: () => Promise.resolve(0) },
    rendezVousSuivi: { count: () => Promise.resolve(0) },
  });
  const sub = (extra: object) => ({
    findUnique: () =>
      Promise.resolve({
        id: "x",
        type: "commercial",
        contactEmail: "a",
        contactEmailHash: null,
        details: {},
        ficheClientId: null,
        deletedAt: new Date(),
      }),
    ...extra,
  });
  const tx = {
    ...faits(() => dossierTx()),
    submission: sub({
      delete: (...a: unknown[]) => del(...a),
      updateMany: (...a: unknown[]) => maj(...a),
    }),
    activityLog: { create: () => Promise.resolve({}) },
    $queryRaw: () => Promise.resolve([]),
  };
  const global = {
    ...faits(() => dossierGlobal()),
    submission: sub({}),
    $transaction: async (fn: (t: typeof tx) => unknown) => fn(tx),
  };
  return { prisma: global };
});
vi.mock("@/auth", () => ({
  auth: () => Promise.resolve({ user: { id: "u1", role: "super_admin" } }),
}));
vi.mock("@/lib/client-ip", () => ({ getClientIp: () => Promise.resolve("127.0.0.1") }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), updateTag: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureMessage: vi.fn(), captureException: vi.fn() }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v }));
vi.mock("@/server/qualiopi/alertes/alertes-service", () => ({ creerOuDedup: vi.fn() }));
vi.mock("@/features/commercial-application/relances-lead-apporteur", () => ({
  annulerRelancesLeadApporteur: vi.fn().mockResolvedValue(0),
}));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: vi.fn() }));
vi.mock("@/lib/email/templates", () => ({ renderEmailTemplate: vi.fn() }));
vi.mock("@/server/email/opposition", () => ({ enregistrerOppositionPourAdresse: vi.fn() }));

import { eraseSubmissionAction } from "../actions";
import { softDeleteSubmissionAction } from "../reply-actions";

const ID = "22222222-2222-4222-8222-222222222222";

beforeEach(() => {
  vi.clearAllMocks();
  dossierGlobal.mockReturnValue(null);
  dossierTx.mockReturnValue(null);
  del.mockResolvedValue({});
  maj.mockResolvedValue({ count: 1 });
});

describe("la garde relit via tx", () => {
  it("🔴 effacement : un dossier visible seulement dans la transaction refuse le delete", async () => {
    dossierTx.mockReturnValue({ statut: "signe" });
    const f = new FormData();
    f.set("id", ID);
    f.set("motif", "test");
    f.set("mot", "EFFACER");
    const r = await eraseSubmissionAction({ ok: true }, f);
    expect(r.ok).toBe(false);
    expect(dossierTx).toHaveBeenCalled();
    expect(del).not.toHaveBeenCalled();
  });

  it("🔴 corbeille : un dossier visible seulement dans la transaction refuse l'écriture", async () => {
    dossierTx.mockReturnValue({ statut: "signe" });
    const r = await softDeleteSubmissionAction(ID);
    expect(r.ok).toBe(false);
    expect(dossierTx).toHaveBeenCalled();
    expect(maj).not.toHaveBeenCalled();
  });
});
