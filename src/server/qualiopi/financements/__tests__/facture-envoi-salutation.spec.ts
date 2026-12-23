/**
 * Lot S6 — l'e-mail de facture porte l'identité du contact de la fiche, sans
 * toucher au montant, au numéro, à l'échéance ni à la pièce jointe.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const { findFacture, findDocument, enqueue } = vi.hoisted(() => ({
  findFacture: vi.fn(),
  findDocument: vi.fn(),
  enqueue: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    factureFormation: { findUnique: findFacture },
    documentGenere: { findUnique: findDocument },
  },
}));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: enqueue }));
vi.mock("@/lib/r2-storage", () => ({ documentPdfKey: () => "documents/facture.pdf" }));

import { preparerEnvoiFactureEmail } from "../facture-envoi-email";

const facture = (client: Record<string, unknown>) => ({
  id: "f1",
  numero: "AXI-FACT-2026-042",
  statut: "emise",
  documentId: "d1",
  clientId: "c1",
  avoirDeId: null,
  montantHtCents: 100_000,
  montantTtcCents: 120_000,
  echeanceAt: new Date("2026-08-11T12:00:00Z"),
  destinataireNom: "Société Témoin",
  payments: [],
  avoirs: [],
  client: { raisonSociale: "Société Témoin", contactEmail: "contact@example.invalid", ...client },
});

beforeEach(() => {
  vi.clearAllMocks();
  findDocument.mockResolvedValue({ type: "facture", numero: "D-1", hashSha256: "h" });
  enqueue.mockResolvedValue({ enqueued: true });
});

const charge = () => enqueue.mock.calls[0]![3] as Record<string, unknown>;

describe("S6 — salutation de l'e-mail de facture", () => {
  it("contact de la fiche : identité transmise, argent et pièce jointe inchangés", async () => {
    findFacture.mockResolvedValue(
      facture({ contactCivilite: "Mme", contactNomFamille: "SENTINELLE" }),
    );
    await preparerEnvoiFactureEmail({ factureId: "f1" });
    expect(charge()["salutation"]).toEqual({ civilite: "madame", nomFamille: "Sentinelle" });
    expect(charge()["numero"]).toBe("AXI-FACT-2026-042");
    expect(String(charge()["montantLabel"]).replace(/\s/g, " ")).toBe("1 200,00 € TTC");
    expect(charge()["dateEcheanceLabel"]).toBe("11/08/2026");
    expect(enqueue.mock.calls[0]![4].attachments).toEqual([
      { filename: "AXI-FACT-2026-042.pdf", r2Key: "documents/facture.pdf" },
    ]);
  });

  it("autre destinataire saisi à la main : on ne salue pas le contact de la fiche", async () => {
    findFacture.mockResolvedValue(facture({ contactPrenom: "Zoé" }));
    await preparerEnvoiFactureEmail({ factureId: "f1", to: "compta@example.invalid" });
    expect(charge()).not.toHaveProperty("salutation");
  });

  it("fiche sans identité : clé omise", async () => {
    findFacture.mockResolvedValue(facture({}));
    await preparerEnvoiFactureEmail({ factureId: "f1" });
    expect(charge()).not.toHaveProperty("salutation");
  });
});
