/** Effacement en lot : super_admin, motif de la liste fermée, mot EFFACER, détail fiche par fiche. */
import { describe, it, expect, vi, beforeEach } from "vitest";

let role = "super_admin";
const dossierPour = new Set<string>();
const del = vi.fn();
const annuler = vi.fn();

// La trace durable est jugée sur Postgres (`tests/integration/emails-manuels/trace-durable.spec.ts`).
vi.mock("@/server/email-manuel/trace-effacement", () => ({
  preparerTrace: async () => [],
  preparerTraces: async () => [],
  ecrireTrace: async () => {},
  operationsTrace: () => [],
}));
vi.mock("@/lib/prisma", () => {
  let courant = "";
  const tx = {
    submission: {
      findUnique: (a: { where: { id: string } }) => {
        courant = a.where.id;
        return Promise.resolve({
          id: courant,
          type: "commercial",
          contactEmail: "m",
          details: {},
          ficheClientId: null,
          deletedAt: new Date(),
        });
      },
      delete: (...a: unknown[]) => del(...a),
    },
    activityLog: { create: () => Promise.resolve({}) },
    apporteurReseau: {
      findFirst: (a: { where: { OR: { submissionId?: string }[] } }) =>
        Promise.resolve(
          dossierPour.has(a.where.OR[0]?.submissionId ?? "") ? { statut: "signe" } : null,
        ),
      count: () => Promise.resolve(3),
    },
    calendlyEvent: { count: () => Promise.resolve(0) },
    rendezVousSuivi: { count: () => Promise.resolve(0) },
    $queryRaw: () => Promise.resolve([]),
  };
  return { prisma: { ...tx, $transaction: async (fn: (t: typeof tx) => unknown) => fn(tx) } };
});
vi.mock("@/auth", () => ({ auth: () => Promise.resolve({ user: { id: "u1", role } }) }));
vi.mock("@/lib/client-ip", () => ({ getClientIp: () => Promise.resolve("127.0.0.1") }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), updateTag: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureMessage: vi.fn(), captureException: vi.fn() }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v }));
vi.mock("@/server/qualiopi/alertes/alertes-service", () => ({ creerOuDedup: vi.fn() }));
vi.mock("@/features/commercial-application/relances-lead-apporteur", () => ({
  annulerRelancesLeadApporteur: (...a: unknown[]) => annuler(...a),
}));

import { readFileSync } from "node:fs";
import { bulkEffacerCandidatsAction } from "../actions";
import { MOT_CONFIRMATION } from "../garde-suppression-candidat";

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

beforeEach(() => {
  vi.clearAllMocks();
  role = "super_admin";
  dossierPour.clear();
  del.mockResolvedValue({});
  annuler.mockResolvedValue(0);
});

describe("bulkEffacerCandidatsAction", () => {
  it("le mot est celui de la suppression manuelle du dossier client", () => {
    const src = readFileSync("src/features/dossier-client/suppression-manuelle.ts", "utf8");
    expect(src).toContain(`export const MOT_CONFIRMATION = "${MOT_CONFIRMATION}";`);
  });
  it("🔴 refuse tout sans super_admin", async () => {
    role = "admin";
    const r = await bulkEffacerCandidatsAction([A], "test", "EFFACER");
    expect(r.ok).toBe(false);
    expect(del).not.toHaveBeenCalled();
  });
  it("🔴 refuse sans le mot EFFACER", async () => {
    const r = await bulkEffacerCandidatsAction([A], "test", "effacer ");
    expect(r.ok).toBe(false);
    expect(del).not.toHaveBeenCalled();
  });
  it("refuse un motif hors liste", async () => {
    const r = await bulkEffacerCandidatsAction([A], "ménage", "EFFACER");
    expect(r.ok).toBe(false);
    expect(del).not.toHaveBeenCalled();
  });
  it("🔴 refuse « autre » sans détail d'au moins 3 caractères", async () => {
    expect((await bulkEffacerCandidatsAction([A], "autre", "EFFACER")).ok).toBe(false);
    expect((await bulkEffacerCandidatsAction([A], "autre", "EFFACER", "ab")).ok).toBe(false);
    expect(del).not.toHaveBeenCalled();
    expect((await bulkEffacerCandidatsAction([A], "autre", "EFFACER", "abc")).ok).toBe(true);
  });
  it("efface les fiches libres et refuse celle qui a un dossier, avec le détail", async () => {
    dossierPour.add(B);
    const r = await bulkEffacerCandidatsAction([A, B], "doublon", "EFFACER");
    expect(r.ok).toBe(false);
    expect(r.details[0]).toEqual({ id: A, ok: true });
    expect(r.details[1]?.ok).toBe(false);
    expect(r.details[1]?.raison).toMatch(/archivez-le/);
    expect(del).toHaveBeenCalledTimes(1);
  });
  it("🔴 P4 : un id en double ne s'efface qu'une fois", async () => {
    const r = await bulkEffacerCandidatsAction([A, A, B], "test", "EFFACER");
    expect(r.details.map((d) => d.id)).toEqual([A, B]);
    expect(del).toHaveBeenCalledTimes(2);
  });
  it("🔴 P4 : une fiche qui plante n'arrête pas le lot et rend sa propre raison", async () => {
    del.mockRejectedValueOnce(new Error("base coupée"));
    const r = await bulkEffacerCandidatsAction([A, B], "test", "EFFACER");
    expect(r.ok).toBe(false);
    expect(r.details[0]).toMatchObject({ id: A, ok: false });
    expect(r.details[0]?.raison).toBeTruthy();
    expect(r.details[1]).toEqual({ id: B, ok: true });
  });
});
