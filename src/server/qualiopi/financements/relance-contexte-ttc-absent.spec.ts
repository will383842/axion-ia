/** Détail d'une relance : sans TTC renseigné, le reste dû est HT + TVA. */

import { describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ findMany: vi.fn() }));

vi.mock("@/lib/prisma", () => ({ prisma: { relanceProposee: { findMany: h.findMany } } }));

import { getDetailsRelances } from "./relance-contexte";

describe("getDetailsRelances — TTC non renseigné", () => {
  it("le reste dû comprend la TVA de la facture et de l'avoir partiel", async () => {
    h.findMany.mockResolvedValueOnce([
      {
        id: "r1",
        palier: "j30",
        factureFormationId: "f1",
        factureFormation: {
          id: "f1",
          numero: "AXI-FACT-2026-001",
          statut: "emise",
          avoirDeId: null,
          montantHtCents: 100_000,
          montantTvaCents: 20_000,
          montantTtcCents: null,
          echeanceAt: null,
          destinataire: "entreprise",
          destinataireNom: "ACME",
          dossierFinancement: null,
          client: null,
          payments: [],
          avoirs: [
            {
              montantHtCents: -50_000,
              montantTvaCents: -10_000,
              montantTtcCents: null,
              statut: "emise",
            },
          ],
        },
      },
    ]);
    h.findMany.mockResolvedValueOnce([]);
    const details = await getDetailsRelances(["r1"]);
    expect(details.get("r1")?.resteDuCents).toBe(60_000);
  });
});
