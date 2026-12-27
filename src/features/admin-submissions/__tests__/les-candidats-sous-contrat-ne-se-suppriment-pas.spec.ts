/**
 * Un candidat qui a un dossier apporteur ne se supprime jamais définitivement (07/12/2026).
 * Corbeille ET effacement refusés dès qu'un dossier existe (tout statut) ou que le candidat est retenu ;
 * un échange à venir avertit seulement. L'effacement ne part que de la corbeille, sous verrou de ligne.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const dossier = vi.fn();
const rang = vi.fn();
const echanges = vi.fn();
const retenus = vi.fn();
const lock = vi.fn();
let deletedAt: Date | null = new Date();
let hashFiche: string | null = null;
const del = vi.fn();
const logCreate = vi.fn();

// La trace durable est jugée sur Postgres (`tests/integration/emails-manuels/trace-durable.spec.ts`).
vi.mock("@/server/email-manuel/trace-effacement", () => ({
  preparerTrace: async () => [],
  preparerTraces: async () => [],
  ecrireTrace: async () => {},
  operationsTrace: () => [],
}));
vi.mock("@/lib/prisma", () => {
  const tx = {
    submission: {
      findUnique: () =>
        Promise.resolve({
          id: "x",
          type: "commercial",
          contactEmail: "a",
          details: {},
          ficheClientId: null,
          deletedAt,
          contactEmailHash: hashFiche,
        }),
      delete: (...a: unknown[]) => del(...a),
    },
    activityLog: { create: (...a: unknown[]) => logCreate(...a) },
    apporteurReseau: { findFirst: (a: unknown) => dossier(a), count: () => rang() },
    calendlyEvent: { count: () => echanges() },
    rendezVousSuivi: { count: () => retenus() },
    $queryRaw: (...a: unknown[]) => lock(...a),
  };
  return { prisma: { ...tx, $transaction: async (fn: (t: typeof tx) => unknown) => fn(tx) } };
});
vi.mock("@/auth", () => ({
  auth: () => Promise.resolve({ user: { id: "admin-1", role: "super_admin" } }),
}));
vi.mock("@/lib/client-ip", () => ({ getClientIp: () => Promise.resolve("127.0.0.1") }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), updateTag: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureMessage: vi.fn(), captureException: vi.fn() }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v }));
vi.mock("@/server/qualiopi/alertes/alertes-service", () => ({ creerOuDedup: vi.fn() }));
vi.mock("@/features/commercial-application/relances-lead-apporteur", () => ({
  annulerRelancesLeadApporteur: vi.fn().mockResolvedValue(0),
}));

import { eraseSubmissionAction } from "../actions";
import { decider } from "../garde-suppression-candidat";

const ID = "22222222-2222-4222-8222-222222222222";
function form(extra: Record<string, string> = {}): FormData {
  const f = new FormData();
  f.set("id", ID);
  f.set("motif", "test");
  f.set("mot", "EFFACER");
  for (const [k, v] of Object.entries(extra)) f.set(k, v);
  return f;
}

beforeEach(() => {
  vi.clearAllMocks();
  dossier.mockResolvedValue(null);
  retenus.mockResolvedValue(0);
  lock.mockResolvedValue([]);
  deletedAt = new Date();
  hashFiche = null;
  rang.mockResolvedValue(12);
  echanges.mockResolvedValue(0);
  del.mockResolvedValue({});
  logCreate.mockResolvedValue({});
});

describe("décision pure", () => {
  it.each(["signe", "a_verifier", "resilie", "dossier_en_cours", "a_completer", "refuse"])(
    "🔴 %s : ni corbeille ni effacement (archiver seulement)",
    (statut) => {
      const d = decider({
        dossier: { statut },
        echangeAVenir: false,
        retenu: false,
      });
      expect(d.corbeillePermise).toBe(false);
      expect(d.effacementPermis).toBe(false);
      expect(d.refus).toBe("Dossier apporteur ouvert : archivez la fiche");
      expect(String(d.refusEffacement)).not.toMatch(/AXI-APT|\d{3}/);
    },
  );
  it("🔴 retenu sans dossier : archiver seulement", () => {
    const d = decider({ dossier: null, echangeAVenir: false, retenu: true });
    expect(d.corbeillePermise).toBe(false);
    expect(d.effacementPermis).toBe(false);
  });
  it("sans dossier : tout est permis, un échange à venir avertit seulement", () => {
    const d = decider({ dossier: null, echangeAVenir: true, retenu: false });
    expect(d.corbeillePermise && d.effacementPermis).toBe(true);
    expect(d.avertissement).toMatch(/Calendly/);
  });
});

describe("eraseSubmissionAction", () => {
  it("🔴 refuse l'effacement quand un dossier existe, quel que soit son statut", async () => {
    for (const statut of ["dossier_en_cours", "signe", "refuse"]) {
      dossier.mockResolvedValue({ statut, creeAt: new Date() });
      const r = await eraseSubmissionAction({ ok: true }, form());
      expect(r).toEqual({
        ok: false,
        error: "Dossier apporteur existant : archivez-le, il ne se supprime pas ici.",
      });
    }
    expect(del).not.toHaveBeenCalled();
  });

  it("🔴 P1 : 2e candidature de la même adresse, dossier signé relié à la 1re : effacement refusé", async () => {
    hashFiche = "h".repeat(64);
    // Le dossier n'est relié qu'à l'AUTRE fiche : il ne se trouve que par l'empreinte.
    dossier.mockImplementation((a: { where: { OR: Record<string, unknown>[] } }) =>
      Promise.resolve(
        a.where.OR.some((c) => c["emailHash"] === "h".repeat(64)) ? { statut: "signe" } : null,
      ),
    );
    const r = await eraseSubmissionAction({ ok: true }, form());
    expect(r.ok).toBe(false);
    expect(del).not.toHaveBeenCalled();
  });

  it("P1 : sans empreinte stockée, elle est recalculée depuis l'adresse", async () => {
    hashFiche = null; // contactEmail du mock = « a » (décrypté tel quel)
    await eraseSubmissionAction({ ok: true }, form());
    const where = (dossier.mock.calls[0]?.[0] as { where: { OR: unknown[] } }).where;
    expect(where.OR.length).toBe(2);
  });

  it("efface sans dossier", async () => {
    expect(await eraseSubmissionAction({ ok: true }, form())).toEqual({ ok: true });
    expect(del).toHaveBeenCalledTimes(1);
  });

  it("🔴 refuse une fiche qui n'est pas à la corbeille", async () => {
    deletedAt = null;
    const r = await eraseSubmissionAction({ ok: true }, form());
    expect(r).toEqual({ ok: false, error: "Mettez d'abord la fiche à la corbeille." });
    expect(del).not.toHaveBeenCalled();
  });

  it("🔴 refuse une fiche retenue", async () => {
    retenus.mockResolvedValue(1);
    const r = await eraseSubmissionAction({ ok: true }, form());
    expect(r.ok).toBe(false);
    expect(del).not.toHaveBeenCalled();
  });

  it("🔴 course : un dossier apparu entre le premier contrôle et le delete annule l'effacement", async () => {
    // 1er passage (hors transaction) : libre ; 2e passage (sous verrou) : un dossier est apparu.
    dossier
      .mockResolvedValueOnce(null)
      .mockResolvedValue({ statut: "dossier_en_cours", creeAt: new Date() });
    const r = await eraseSubmissionAction({ ok: true }, form());
    expect(r.ok).toBe(false);
    expect(lock).toHaveBeenCalledTimes(1);
    expect(del).not.toHaveBeenCalled();
  });

  it("verrouille la ligne (FOR UPDATE) avant le delete", async () => {
    await eraseSubmissionAction({ ok: true }, form());
    expect(String((lock.mock.calls[0]?.[0] as string[]).join(""))).toContain("FOR UPDATE");
    expect(lock.mock.invocationCallOrder[0]).toBeLessThan(del.mock.invocationCallOrder[0]!);
  });

  it("🔴 refuse « autre » sans détail d'au moins 3 caractères", async () => {
    for (const reason of [undefined, "  ", "ab"]) {
      const f = form({ motif: "autre" });
      if (reason !== undefined) f.set("reason", reason);
      expect((await eraseSubmissionAction({ ok: true }, f)).ok).toBe(false);
    }
    expect(del).not.toHaveBeenCalled();
    expect(
      await eraseSubmissionAction({ ok: true }, form({ motif: "autre", reason: "abc" })),
    ).toEqual({ ok: true });
  });

  it("🔴 le journal garde le code du motif et la longueur du détail, jamais le texte libre", async () => {
    await eraseSubmissionAction(
      { ok: true },
      form({ motif: "autre", reason: "Nadia Exemple a téléphoné" }),
    );
    const trace = logCreate.mock.calls[0]?.[0] as { data: { changes: Record<string, unknown> } };
    expect(trace.data.changes["motif"]).toBe("autre");
    expect(trace.data.changes["detailLongueur"]).toBe("Nadia Exemple a téléphoné".length);
    expect(JSON.stringify(trace)).not.toMatch(/Nadia|téléphoné/);
  });
});
