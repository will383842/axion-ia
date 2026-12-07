/** Corbeille : journal sans donnée personnelle, relances annulées, avertissement Calendly, lot, restauration. */
import { describe, it, expect, vi, beforeEach } from "vitest";

const logCreate = vi.fn();
const subUpdate = vi.fn();
const annuler = vi.fn();
let statutDossier: string | null = null;
let echangeAVenir = 0;

vi.mock("@/lib/prisma", () => {
  const p = {
    submission: {
      findUnique: () => Promise.resolve({ contactEmail: "chiffre(Nadia@Exemple.fr)" }),
      update: (...a: unknown[]) => subUpdate(...a),
    },
    activityLog: { create: (...a: unknown[]) => logCreate(...a) },
    apporteurReseau: {
      findFirst: () =>
        Promise.resolve(statutDossier ? { statut: statutDossier, creeAt: new Date() } : null),
      count: () => Promise.resolve(5),
    },
    calendlyEvent: { count: () => Promise.resolve(echangeAVenir) },
    $transaction: (ops: Promise<unknown>[]) => Promise.all(ops),
  };
  return { prisma: p };
});
vi.mock("@/auth", () => ({
  auth: () => Promise.resolve({ user: { id: "admin-1", role: "admin" } }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), updateTag: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureMessage: vi.fn(), captureException: vi.fn() }));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: string) => v.replace(/^chiffre\(|\)$/g, ""),
  isDecryptedEmailUsable: () => true,
}));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: vi.fn() }));
vi.mock("@/lib/email/templates", () => ({ renderEmailTemplate: vi.fn() }));
vi.mock("@/server/email/opposition", () => ({ enregistrerOppositionPourAdresse: vi.fn() }));
vi.mock("@/features/commercial-application/relances-lead-apporteur", () => ({
  annulerRelancesLeadApporteur: (...a: unknown[]) => annuler(...a),
}));

import {
  softDeleteSubmissionAction,
  restoreSubmissionAction,
  bulkCorbeilleCandidatsAction,
} from "../reply-actions";

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

beforeEach(() => {
  vi.clearAllMocks();
  statutDossier = null;
  echangeAVenir = 0;
  subUpdate.mockResolvedValue({});
  logCreate.mockResolvedValue({});
  annuler.mockResolvedValue(2);
});

describe("corbeille", () => {
  it("journalise submission.trashed SANS nom ni e-mail et annule les relances", async () => {
    const r = await softDeleteSubmissionAction(A);
    expect(r.ok).toBe(true);
    const trace = logCreate.mock.calls[0]?.[0] as { data: Record<string, unknown> };
    expect(trace.data["action"]).toBe("submission.trashed");
    expect(JSON.stringify(trace)).not.toMatch(/Nadia|Exemple/);
    expect(annuler).toHaveBeenCalledWith("Nadia@Exemple.fr", expect.any(String));
  });
  it.each(["signe", "a_verifier", "resilie"])(
    "🔴 refuse la corbeille d'un dossier %s",
    async (s) => {
      statutDossier = s;
      const r = await softDeleteSubmissionAction(A);
      expect(r.ok).toBe(false);
      expect(r.message).toMatch(/archivez-le/);
      expect(subUpdate).not.toHaveBeenCalled();
      expect(annuler).not.toHaveBeenCalled();
    },
  );
  it("un dossier en cours n'empêche pas la corbeille", async () => {
    statutDossier = "dossier_en_cours";
    expect((await softDeleteSubmissionAction(A)).ok).toBe(true);
  });
  it("un échange à venir avertit sans bloquer", async () => {
    echangeAVenir = 1;
    const r = await softDeleteSubmissionAction(A);
    expect(r.ok).toBe(true);
    expect(r.avertissement).toMatch(/Calendly/);
  });
  it("le lot rend le détail fiche par fiche", async () => {
    const r = await bulkCorbeilleCandidatsAction([A]);
    expect(r.ok).toBe(true);
    expect(r.details).toEqual([{ id: A, ok: true }]);
  });
  it("la restauration journalise submission.restored", async () => {
    expect(await restoreSubmissionAction(A)).toEqual({ ok: true });
    const trace = logCreate.mock.calls[0]?.[0] as { data: Record<string, unknown> };
    expect(trace.data["action"]).toBe("submission.restored");
    expect(subUpdate).toHaveBeenCalledWith({ where: { id: A }, data: { deletedAt: null } });
  });
});
