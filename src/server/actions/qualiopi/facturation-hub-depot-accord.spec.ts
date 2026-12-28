/**
 * Chantier OPCO A6 — saisie du DÉPÔT (fait par l'entreprise sur son espace
 * OPCO) et de la DATE DE L'ACCORD ÉCRIT, au travers des Server Actions.
 *
 * Le module `dossier-financement` est RÉEL : on vérifie que l'écriture reste
 * conditionnée au statut lu (verrou optimiste), que le statut ne bouge pas au
 * dépôt, et que le journal ne porte aucune donnée personnelle.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const h = vi.hoisted(() => ({
  findUniqueOrThrow: vi.fn(),
  findUnique: vi.fn(),
  updateMany: vi.fn(),
  log: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    dossierFinancement: {
      findUniqueOrThrow: (...a: unknown[]) => h.findUniqueOrThrow(...a),
      // Lecture du recalcul des parts : dossier sans session, rien à recalculer.
      findUnique: (...a: unknown[]) => h.findUnique(...a),
      updateMany: (...a: unknown[]) => h.updateMany(...a),
    },
  },
}));

vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: vi.fn().mockResolvedValue({ userId: "admin-1", role: "super_admin" }),
  requireHabilitation: vi.fn().mockResolvedValue({ userId: "admin-1", role: "super_admin" }),
  logQualiopiActivity: (...a: unknown[]) => h.log(...a),
}));

// La transaction de facturation exécute simplement le rappel sur le même client.
vi.mock("@/server/partners-sync/producteurs/facturation", () => ({
  emettreFinancementMisAJour: vi.fn(),
  transactionFaitFacturation: async (
    client: unknown,
    fn: (tx: unknown) => Promise<unknown>,
  ): Promise<unknown> => fn(client),
}));

import { enregistrerDepotDossierAction, transitionnerDossierAction } from "./facturation-hub";
import { AVERTISSEMENT_PARTS_NON_RECALCULEES } from "@/server/qualiopi/financements/dossier-financement";
import { requireHabilitation } from "@/server/actions/qualiopi/_guards";

const DOSSIER = "11111111-1111-4111-8111-111111111111";

beforeEach(() => {
  vi.clearAllMocks();
  h.updateMany.mockResolvedValue({ count: 1 });
  h.findUnique.mockResolvedValue(null);
  // Le 4 octobre 2026 à 23 h 30 à Paris (21 h 30 UTC) : le 5 est encore demain.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-10-04T21:30:00.000Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("enregistrerDepotDossierAction", () => {
  it("pose depotFaitLe (jour, minuit UTC) et le n° OPCO, sans toucher au statut, et journalise", async () => {
    h.findUniqueOrThrow.mockResolvedValue({ statut: "a_monter", trainingSessionId: "s-1" });
    const r = await enregistrerDepotDossierAction({
      dossierId: DOSSIER,
      depotFaitLe: "2026-10-02",
      numeroDossierExterne: "ATL-2026-123",
    });
    expect(r).toEqual({ data: { dossierId: DOSSIER } });
    expect(requireHabilitation).toHaveBeenCalledWith("deposer_demande_financeur");

    const arg = h.updateMany.mock.calls[0]?.[0] as {
      where: Record<string, unknown>;
      data: Record<string, unknown>;
    };
    expect(arg.where).toEqual({ id: DOSSIER, statut: "a_monter" });
    expect(arg.data["depotFaitLe"]).toEqual(new Date("2026-10-02T00:00:00.000Z"));
    expect(arg.data["numeroDossierExterne"]).toBe("ATL-2026-123");
    expect(arg.data).not.toHaveProperty("statut");

    const log = h.log.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(log["action"]).toBe("facturation.dossier.depot_saisi");
    expect(log["targetType"]).toBe("DossierFinancement");
    expect(log["targetId"]).toBe(DOSSIER);
    expect(log["changes"]).toEqual({
      depotFaitLe: "2026-10-02",
      numeroDossierExterne: "ATL-2026-123",
      trainingSessionId: "s-1",
    });
  });

  it("dossier clos → refus, aucune écriture", async () => {
    h.findUniqueOrThrow.mockResolvedValue({ statut: "clos", trainingSessionId: null });
    const r = await enregistrerDepotDossierAction({
      dossierId: DOSSIER,
      depotFaitLe: "2026-10-02",
    });
    expect("error" in r).toBe(true);
    expect(h.updateMany).not.toHaveBeenCalled();
    expect(h.log).not.toHaveBeenCalled();
  });

  it("écriture concurrente (statut changé entre lecture et écriture) → erreur, pas de journal", async () => {
    h.findUniqueOrThrow.mockResolvedValue({ statut: "envoye", trainingSessionId: null });
    h.updateMany.mockResolvedValue({ count: 0 });
    const r = await enregistrerDepotDossierAction({
      dossierId: DOSSIER,
      depotFaitLe: "2026-10-02",
    });
    expect(r).toEqual({ error: expect.stringContaining("concurrente") });
    expect(h.log).not.toHaveBeenCalled();
  });

  it("date mal formée → refus", async () => {
    const r = await enregistrerDepotDossierAction({
      dossierId: DOSSIER,
      depotFaitLe: "02/10/2026",
    });
    expect("error" in r).toBe(true);
    expect(h.findUniqueOrThrow).not.toHaveBeenCalled();
  });

  it("jour impossible (31 février) → refus, pas de report silencieux au 3 mars", async () => {
    const r = await enregistrerDepotDossierAction({
      dossierId: DOSSIER,
      depotFaitLe: "2026-02-31",
    });
    expect(r).toEqual({ error: "Date de dépôt invalide." });
    expect(h.updateMany).not.toHaveBeenCalled();
  });

  it("date de dépôt dans le futur (jour civil de Paris) → refus, aucune écriture", async () => {
    const r = await enregistrerDepotDossierAction({
      dossierId: DOSSIER,
      depotFaitLe: "2026-10-05",
    });
    expect(r).toEqual({ error: expect.stringContaining("futur") });
    expect(h.updateMany).not.toHaveBeenCalled();
  });

  it("dépôt daté d'aujourd'hui (jour de Paris) → accepté", async () => {
    h.findUniqueOrThrow.mockResolvedValue({ statut: "a_monter", trainingSessionId: "s-1" });
    const r = await enregistrerDepotDossierAction({
      dossierId: DOSSIER,
      depotFaitLe: "2026-10-04",
    });
    expect(r).toEqual({ data: { dossierId: DOSSIER } });
  });
});

describe("transitionnerDossierAction — date de l'accord écrit", () => {
  it("accord_recu : accordEcritLe posé dans la MÊME écriture conditionnée, et journalisé", async () => {
    h.findUniqueOrThrow.mockResolvedValue({ statut: "envoye" });
    const r = await transitionnerDossierAction({
      dossierId: DOSSIER,
      vers: "accord_recu",
      accordEcritLe: "2026-09-30",
    });
    expect(r).toEqual({ data: { statut: "accord_recu" } });
    const arg = h.updateMany.mock.calls[0]?.[0] as {
      where: Record<string, unknown>;
      data: Record<string, unknown>;
    };
    expect(arg.where).toEqual({ id: DOSSIER, statut: "envoye" });
    expect(arg.data["statut"]).toBe("accord_recu");
    expect(arg.data["accordEcritLe"]).toEqual(new Date("2026-09-30T00:00:00.000Z"));
    expect(arg.data["accordAt"]).toBeInstanceOf(Date);
    const log = h.log.mock.calls[0]?.[0] as { changes: Record<string, unknown> };
    expect(log.changes["accordEcritLe"]).toBe("2026-09-30");
  });

  it.each(["accord_recu", "refuse"])(
    "« %s » dont le recalcul échoue : statut écrit, avertissement à l'écran et au journal",
    async (vers) => {
      const journal = vi.spyOn(console, "error").mockImplementation(() => undefined);
      h.findUnique.mockRejectedValue(new Error("verrou non obtenu"));
      h.findUniqueOrThrow.mockResolvedValue({ statut: "envoye" });
      expect(await transitionnerDossierAction({ dossierId: DOSSIER, vers })).toEqual({
        data: { statut: vers, avertissement: AVERTISSEMENT_PARTS_NON_RECALCULEES },
      });
      expect(h.log.mock.calls[0]?.[0]).toMatchObject({ changes: { vers, partsAJour: false } });
      journal.mockRestore();
    },
  );

  it("accordEcritLe impossible (13e mois, 31 février) → message clair, aucune écriture", async () => {
    for (const accordEcritLe of ["2026-13-01", "2026-02-31"]) {
      const r = await transitionnerDossierAction({
        dossierId: DOSSIER,
        vers: "accord_recu",
        accordEcritLe,
      });
      expect(r).toEqual({ error: "Date de l'accord écrit invalide." });
    }
    expect(h.updateMany).not.toHaveBeenCalled();
  });

  it("accordEcritLe hors d'un passage à l'accord → refus, aucune écriture", async () => {
    h.findUniqueOrThrow.mockResolvedValue({ statut: "a_monter" });
    const r = await transitionnerDossierAction({
      dossierId: DOSSIER,
      vers: "envoye",
      accordEcritLe: "2026-09-30",
    });
    expect("error" in r).toBe(true);
    expect(h.updateMany).not.toHaveBeenCalled();
  });
});
