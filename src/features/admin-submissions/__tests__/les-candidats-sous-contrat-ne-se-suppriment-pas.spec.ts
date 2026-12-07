/**
 * Un candidat qui a un dossier apporteur ne se supprime jamais définitivement (07/12/2026).
 * La corbeille est refusée pour signé / à vérifier / résilié ; un échange à venir avertit seulement.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const dossier = vi.fn();
const rang = vi.fn();
const echanges = vi.fn();
const del = vi.fn();
const logCreate = vi.fn();

vi.mock("@/lib/prisma", () => {
  const tx = {
    submission: {
      findUnique: () =>
        Promise.resolve({ id: "x", type: "commercial", contactEmail: "a", details: {} }),
      delete: (...a: unknown[]) => del(...a),
    },
    activityLog: { create: (...a: unknown[]) => logCreate(...a) },
    apporteurReseau: { findFirst: () => dossier(), count: () => rang() },
    calendlyEvent: { count: () => echanges() },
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
import { decider, formaterNumeroDossier } from "../garde-suppression-candidat";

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
  rang.mockResolvedValue(12);
  echanges.mockResolvedValue(0);
  del.mockResolvedValue({});
  logCreate.mockResolvedValue({});
});

describe("décision pure", () => {
  it("numérote AXI-APT-0xx", () => {
    expect(formaterNumeroDossier(7)).toBe("AXI-APT-007");
  });
  it.each(["signe", "a_verifier", "resilie"])("%s : ni corbeille ni effacement", (statut) => {
    const d = decider({ dossier: { statut, numero: "AXI-APT-012" }, echangeAVenir: false });
    expect(d.corbeillePermise).toBe(false);
    expect(d.effacementPermis).toBe(false);
  });
  it.each(["dossier_en_cours", "a_completer", "refuse"])(
    "%s : corbeille permise, effacement refusé",
    (statut) => {
      const d = decider({ dossier: { statut, numero: "AXI-APT-012" }, echangeAVenir: false });
      expect(d.corbeillePermise).toBe(true);
      expect(d.effacementPermis).toBe(false);
    },
  );
  it("sans dossier : tout est permis, un échange à venir avertit seulement", () => {
    const d = decider({ dossier: null, echangeAVenir: true });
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
        error: "Dossier AXI-APT-012 : archivez-le, il ne se supprime pas ici.",
      });
    }
    expect(del).not.toHaveBeenCalled();
  });

  it("efface sans dossier", async () => {
    expect(await eraseSubmissionAction({ ok: true }, form())).toEqual({ ok: true });
    expect(del).toHaveBeenCalledTimes(1);
  });
});
