// Art. 3.3 daté de la RÉCEPTION : un devis ou une facture émis après, grâce à la personne, ne la retire pas ;
// les présentations des autres personnes ne comptent jamais ici (elles se jugent par l'horodatage).
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => ({ signalements: vi.fn(), societe: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/presentations", () => ({
  lireSignalements: (...a: unknown[]) => h.signalements(...a),
}));
vi.mock("@/features/apporteurs-reseau/occupation", () => ({
  priseEnChargeSocieteOccupe: (...a: unknown[]) => h.societe(...a),
}));

import { entrepriseDejaClienteALaReception } from "../entreprise-libre";

const RECUE = new Date("2026-12-14T09:00:00Z");
const SIRET = "73282932000074";

beforeEach(() => {
  vi.clearAllMocks();
  h.signalements.mockResolvedValue([]);
  h.societe.mockResolvedValue(false);
});

describe("entrepriseDejaClienteALaReception", () => {
  it("lit les pièces À LA DATE de réception, avec la fenêtre qui sépare les pièces postérieures", async () => {
    await entrepriseDejaClienteALaReception(SIRET, RECUE);
    expect(h.signalements.mock.calls[0]![1]).toEqual(RECUE);
    expect(h.signalements.mock.calls[0]![4]).toEqual({
      ouverteAt: RECUE,
      devisSignesAvantSeulement: true,
    });
  });

  it("facture ou devis ANTÉRIEURS à la réception : déjà cliente", async () => {
    h.signalements.mockResolvedValue([{ type: "facture_recente", nombre: 1 }]);
    expect(await entrepriseDejaClienteALaReception(SIRET, RECUE)).toBe(true);
    h.signalements.mockResolvedValue([{ type: "devis_signe_non_facture", nombre: 1 }]);
    expect(await entrepriseDejaClienteALaReception(SIRET, RECUE)).toBe(true);
  });

  it("pièces émises APRÈS la réception : pas cliente", async () => {
    h.signalements.mockResolvedValue([
      { type: "facture_recente", nombre: 1, posterieureA: RECUE },
      { type: "devis_recent", nombre: 2, posterieurA: RECUE },
    ]);
    expect(await entrepriseDejaClienteALaReception(SIRET, RECUE)).toBe(false);
  });

  it("présentation d'un autre : ignorée (jugée par horodatage ailleurs)", async () => {
    h.signalements.mockResolvedValue([
      { type: "deja_presentee", apporteur: "X", statut: "reservee", jusquAu: null },
    ]);
    expect(await entrepriseDejaClienteALaReception(SIRET, RECUE)).toBe(false);
  });

  it("prise en charge de la Société lue à la réception, sans celles enregistrées après", async () => {
    h.societe.mockResolvedValue(true);
    expect(await entrepriseDejaClienteALaReception(SIRET, RECUE)).toBe(true);
    expect(h.societe.mock.calls[0]![1]).toEqual(RECUE);
    expect(h.societe.mock.calls[0]![3]).toEqual({ ignorerEnregistreesApres: RECUE });
  });

  it("contrôle en panne : null (un humain tranche)", async () => {
    h.signalements.mockRejectedValue(new Error("db"));
    expect(await entrepriseDejaClienteALaReception(SIRET, RECUE)).toBeNull();
  });
});
