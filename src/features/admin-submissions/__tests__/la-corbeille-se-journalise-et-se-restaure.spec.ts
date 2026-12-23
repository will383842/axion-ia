/** Corbeille : journal sans donnée personnelle, relances annulées, avertissement Calendly, lot, restauration. */
import { describe, it, expect, vi, beforeEach } from "vitest";

const logCreate = vi.fn();
const subUpdate = vi.fn();
const annuler = vi.fn();
let statutDossier: string | null = null;
let echangeAVenir = 0;
let retenu = 0;
let lignes = 1;
const lock = vi.fn();
const updateMany = vi.fn();

vi.mock("@/lib/prisma", () => {
  const p = {
    submission: {
      findUnique: () => Promise.resolve({ contactEmail: "chiffre(Nadia@Exemple.fr)" }),
      updateMany: (...a: unknown[]) => updateMany(...a),
    },
    activityLog: { create: (...a: unknown[]) => logCreate(...a) },
    apporteurReseau: {
      findFirst: () =>
        Promise.resolve(statutDossier ? { statut: statutDossier, creeAt: new Date() } : null),
      count: () => Promise.resolve(5),
    },
    calendlyEvent: { count: () => Promise.resolve(echangeAVenir) },
    rendezVousSuivi: { count: () => Promise.resolve(retenu) },
    $queryRaw: (...a: unknown[]) => lock(...a),
    $transaction: async (fn: (t: unknown) => unknown) => fn(p),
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
  retenu = 0;
  lignes = 1;
  lock.mockResolvedValue([]);
  updateMany.mockImplementation(() => Promise.resolve({ count: lignes }));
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
  it.each(["signe", "a_verifier", "resilie", "dossier_en_cours", "a_completer", "refuse"])(
    "🔴 refuse la corbeille d'un dossier %s (archiver seulement)",
    async (s) => {
      statutDossier = s;
      const r = await softDeleteSubmissionAction(A);
      expect(r.ok).toBe(false);
      expect(r.message).toBe("Dossier apporteur ouvert : archivez la fiche");
      expect(updateMany).not.toHaveBeenCalled();
      expect(logCreate).not.toHaveBeenCalled();
      expect(annuler).not.toHaveBeenCalled();
    },
  );
  it("🔴 refuse la corbeille d'un candidat retenu", async () => {
    retenu = 1;
    const r = await softDeleteSubmissionAction(A);
    expect(r.ok).toBe(false);
    expect(updateMany).not.toHaveBeenCalled();
  });
  it("🔴 verrouille la ligne et n'écrit que si deletedAt est nul ; rien n'est journalisé si count !== 1", async () => {
    lignes = 0;
    const r = await softDeleteSubmissionAction(A);
    expect(r.ok).toBe(false);
    expect(lock).toHaveBeenCalledTimes(1);
    expect(updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: A, deletedAt: null } }),
    );
    expect(logCreate).not.toHaveBeenCalled();
    expect(annuler).not.toHaveBeenCalled();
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
  it("🔴 le lot écarte les doublons : une fiche passée deux fois n'est traitée qu'une fois", async () => {
    const r = await bulkCorbeilleCandidatsAction([A, A]);
    expect(r.details).toEqual([{ id: A, ok: true }]);
    expect(updateMany).toHaveBeenCalledTimes(1);
  });
  it("🔴 le lot : l'échec d'une fiche n'interrompt pas les suivantes, et rend { id, ok, raison }", async () => {
    const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    lock.mockRejectedValueOnce(new Error("base indisponible"));
    const r = await bulkCorbeilleCandidatsAction([A, B]);
    expect(r.ok).toBe(false);
    expect(r.details).toHaveLength(2);
    expect(r.details[0]).toMatchObject({ id: A, ok: false });
    expect(r.details[0]?.raison).toMatch(/réessayez/);
    expect(r.details[1]).toEqual({ id: B, ok: true });
  });
  it("la restauration journalise submission.restored, seulement si la fiche était à la corbeille", async () => {
    expect(await restoreSubmissionAction(A)).toEqual({ ok: true });
    const trace = logCreate.mock.calls[0]?.[0] as { data: Record<string, unknown> };
    expect(trace.data["action"]).toBe("submission.restored");
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: A, deletedAt: { not: null } },
      data: { deletedAt: null },
    });
  });
  it("🔴 restaurer une fiche qui n'est pas à la corbeille : réponse propre, rien de journalisé", async () => {
    lignes = 0;
    const r = await restoreSubmissionAction(A);
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/Rien à restaurer/);
    expect(logCreate).not.toHaveBeenCalled();
  });
});
