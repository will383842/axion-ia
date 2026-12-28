/**
 * `ciblesDEssai` : quelles cibles d'alerte relèvent d'un essai ?
 *
 * La règle de prudence est vérifiée partout : type inconnu, cible introuvable,
 * identifiant illisible ou lecture en panne = RÉEL, l'alerte reste.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  trainingSession: { findMany: vi.fn() },
  enrollment: { findMany: vi.fn() },
  documentGenere: { findMany: vi.fn() },
  factureFormation: { findMany: vi.fn() },
  dossierFinancement: { findMany: vi.fn() },
  reclamation: { findMany: vi.fn() },
  devis: { findMany: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ prisma: db }));

import { ciblesDEssai, cleCible } from "../cibles-essai";

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [A, B, C, D] = [uuid(1), uuid(2), uuid(3), uuid(4)] as const;
const essai = { estTestInterne: true };
const reel = { estTestInterne: false };

/** Les identifiants jugés d'essai pour ce type. */
async function juger(cibleType: string, ids: string[]): Promise<string[]> {
  const cles = await ciblesDEssai(ids.map((cibleId) => ({ cibleType, cibleId })));
  return ids.filter((id) => cles.has(cleCible(cibleType, id)));
}

describe("ciblesDEssai", () => {
  beforeEach(() => {
    for (const m of Object.values(db)) m.findMany.mockReset().mockResolvedValue([]);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  it("session", async () => {
    db.trainingSession.findMany.mockResolvedValue([
      { id: A, ...essai },
      { id: B, ...reel },
    ]);
    expect(await juger("TrainingSession", [A, B])).toEqual([A]);
  });

  it("inscription : son drapeau OU celui de sa session", async () => {
    db.enrollment.findMany.mockResolvedValue([
      { id: A, ...essai, session: reel },
      { id: B, ...reel, session: essai },
      { id: C, ...reel, session: reel },
    ]);
    expect(await juger("Enrollment", [A, B, C])).toEqual([A, B]);
  });

  it("pièce : session d'essai ou numéro d'essai ; sans session et numéro légal = réelle", async () => {
    db.documentGenere.findMany.mockResolvedValue([
      { id: A, numero: "AXI-DOC-2026-001", session: essai },
      { id: B, numero: "AXI-DOC-ESSAI-2026-0A1B2C", session: null },
      { id: C, numero: "AXI-DOC-2026-002", session: null },
      { id: D, numero: "AXI-DOC-2026-003", session: reel },
    ]);
    expect(await juger("DocumentGenere", [A, B, C, D])).toEqual([A, B]);
  });

  it("facture : même jugement que `estFactureReelle`", async () => {
    db.factureFormation.findMany.mockResolvedValue([
      { id: A, numero: "AXI-FACT-2026-001", session: essai, enrollment: null },
      { id: B, numero: "AXI-FACT-2026-002", session: null, enrollment: null },
    ]);
    expect(await juger("FactureFormation", [A, B])).toEqual([A]);
  });

  it("dossier de financement : par sa session, réel s'il n'en a pas", async () => {
    db.dossierFinancement.findMany.mockResolvedValue([
      { id: A, trainingSession: essai },
      { id: B, trainingSession: null },
      { id: C, trainingSession: reel },
    ]);
    expect(await juger("DossierFinancement", [A, B, C])).toEqual([A]);
  });

  it("réclamation : par son inscription ; sans inscription ou inscription introuvable = réelle", async () => {
    db.reclamation.findMany.mockResolvedValue([
      { id: A, enrollmentId: uuid(11) },
      { id: B, enrollmentId: null },
      { id: C, enrollmentId: uuid(12) },
      { id: D, enrollmentId: uuid(13) },
    ]);
    db.enrollment.findMany.mockResolvedValue([
      { id: uuid(11), ...reel, session: essai },
      { id: uuid(12), ...reel, session: reel },
    ]);
    expect(await juger("Reclamation", [A, B, C, D])).toEqual([A]);
  });

  it("devis : fiche du banc d'essai seulement, et jamais s'il porte une session réelle", async () => {
    const testInterne = { clientId: uuid(20) };
    db.devis.findMany.mockResolvedValue([
      { id: A, client: { testInterne }, sessions: [] },
      { id: B, client: { testInterne: null }, sessions: [] },
      { id: C, client: { testInterne }, sessions: [reel] },
    ]);
    expect(await juger("Devis", [A, B, C])).toEqual([A]);
  });

  it("🔴 type inconnu, cible absente, introuvable ou non UUID : réel, sans lecture inutile", async () => {
    const r = await ciblesDEssai([
      { cibleType: "EmailLog", cibleId: A },
      { cibleType: "TrainingSession" },
      { cibleId: B },
      { cibleType: null, cibleId: null },
      { cibleType: "Enrollment", cibleId: "pas-un-uuid" },
      { cibleType: "TrainingSession", cibleId: C },
    ]);
    expect(r.size).toBe(0);
    expect(db.enrollment.findMany).not.toHaveBeenCalled();
    expect(db.trainingSession.findMany).toHaveBeenCalledTimes(1);
  });

  it("🔴 une lecture en panne garde les alertes de SON type, les autres restent jugées", async () => {
    db.trainingSession.findMany.mockRejectedValue(new Error("base indisponible"));
    db.enrollment.findMany.mockResolvedValue([{ id: B, ...essai, session: essai }]);
    const r = await ciblesDEssai([
      { cibleType: "TrainingSession", cibleId: A },
      { cibleType: "Enrollment", cibleId: B },
    ]);
    expect([...r]).toEqual([cleCible("Enrollment", B)]);
    expect(console.error).toHaveBeenCalledTimes(1);
  });

  it("une requête par type, identifiants dédoublonnés, jamais de filtre sur le drapeau", async () => {
    await ciblesDEssai([
      { cibleType: "TrainingSession", cibleId: A },
      { cibleType: "TrainingSession", cibleId: A },
      { cibleType: "TrainingSession", cibleId: B },
    ]);
    expect(db.trainingSession.findMany).toHaveBeenCalledTimes(1);
    expect(db.trainingSession.findMany.mock.calls[0]![0].where).toEqual({ id: { in: [A, B] } });
  });
});
