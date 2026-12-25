// @vitest-environment node

/** L'export art. 15 restitue, déchiffrés, entreprise / un mot / porte des SEULS rendez-vous du titulaire. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ evenements: vi.fn(), demandes: vi.fn() }));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    calendlyEvent: { findMany: h.evenements },
    rendezVousDemande: { findMany: h.demandes },
  },
}));

import { encryptPii } from "../pii-crypto";
import { exporterDemandesRendezVousPour } from "../rgpd-dossier-client";

beforeEach(() => {
  vi.clearAllMocks();
  process.env["PII_ENCRYPTION_KEY"] = "b".repeat(64);
});

describe("exporterDemandesRendezVousPour", () => {
  it("cherche par les rendez-vous du titulaire, déchiffre, ne rend jamais l'URI", async () => {
    h.evenements.mockResolvedValue([{ eventUri: "u1" }, { eventUri: null }, { eventUri: "u2" }]);
    const date = new Date("2026-12-20T10:00:00Z");
    h.demandes.mockResolvedValue([
      {
        entrepriseChiffree: encryptPii("Atelier Dupont"),
        unMotChiffre: encryptPii("Un mot"),
        porte: "rendez-vous",
        createdAt: date,
      },
    ]);
    const r = await exporterDemandesRendezVousPour("personne@example.invalid");
    expect(h.evenements).toHaveBeenCalledWith({
      where: { inviteeEmail: "personne@example.invalid" },
      select: { eventUri: true },
    });
    expect(h.demandes.mock.calls[0]![0].where).toEqual({ eventUri: { in: ["u1", "u2"] } });
    expect(r).toEqual([
      { entreprise: "Atelier Dupont", unMot: "Un mot", porte: "rendez-vous", creeLe: date },
    ]);
  });
  it("aucun rendez-vous : liste vide, aucune lecture de la table", async () => {
    h.evenements.mockResolvedValue([]);
    expect(await exporterDemandesRendezVousPour("x@example.invalid")).toEqual([]);
    expect(h.demandes).not.toHaveBeenCalled();
  });
  it("champs déjà effacés : restitués à null", async () => {
    h.evenements.mockResolvedValue([{ eventUri: "u1" }]);
    const date = new Date();
    h.demandes.mockResolvedValue([
      { entrepriseChiffree: null, unMotChiffre: null, porte: "rendez-vous", createdAt: date },
    ]);
    expect(await exporterDemandesRendezVousPour("x@example.invalid")).toEqual([
      { entreprise: null, unMot: null, porte: "rendez-vous", creeLe: date },
    ]);
  });
  it("table absente (non migrée) : null, la route l'écrit en avertissement", async () => {
    h.evenements.mockResolvedValue([{ eventUri: "u1" }]);
    h.demandes.mockRejectedValue(new Error("P2021"));
    expect(await exporterDemandesRendezVousPour("x@example.invalid")).toBeNull();
  });
});
