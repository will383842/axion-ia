// @vitest-environment node

/** C7a — l'export art. 15 restitue la page et le canal d'arrivée des SEULS rendez-vous du titulaire. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  evenements: vi.fn(),
  arrivees: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    calendlyEvent: { findMany: h.evenements },
    rendezVousArrivee: { findMany: h.arrivees },
  },
}));

import { exporterArriveesRendezVousPour } from "../rgpd-dossier-client";

beforeEach(() => vi.clearAllMocks());

describe("exporterArriveesRendezVousPour", () => {
  it("cherche par les rendez-vous du titulaire, rend page, canal et date — jamais l'URI", async () => {
    h.evenements.mockResolvedValue([{ eventUri: "u1" }, { eventUri: null }, { eventUri: "u2" }]);
    const date = new Date("2026-12-07T10:00:00Z");
    h.arrivees.mockResolvedValue([
      { pageArrivee: "/fr/blog/a", canalArrivee: "google", createdAt: date },
    ]);
    const r = await exporterArriveesRendezVousPour("personne@example.invalid");
    expect(h.evenements).toHaveBeenCalledWith({
      where: { inviteeEmail: "personne@example.invalid" },
      select: { eventUri: true },
    });
    expect(h.arrivees.mock.calls[0]![0].where).toEqual({ eventUri: { in: ["u1", "u2"] } });
    expect(r).toEqual([{ pageArrivee: "/fr/blog/a", canalArrivee: "google", creeLe: date }]);
  });
  it("aucun rendez-vous : liste vide, aucune lecture de la table", async () => {
    h.evenements.mockResolvedValue([]);
    expect(await exporterArriveesRendezVousPour("x@example.invalid")).toEqual([]);
    expect(h.arrivees).not.toHaveBeenCalled();
  });
  it("table absente (non migrée) : null, la route l'écrit en avertissement", async () => {
    h.evenements.mockResolvedValue([{ eventUri: "u1" }]);
    h.arrivees.mockRejectedValue(new Error("P2021"));
    expect(await exporterArriveesRendezVousPour("x@example.invalid")).toBeNull();
  });
});
