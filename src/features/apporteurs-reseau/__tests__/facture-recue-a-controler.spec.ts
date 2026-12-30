/**
 * @vitest-environment node
 * Facture reçue pendant une panne d'antivirus : enregistrée AVEC la marque « à contrôler », dans la
 * même transaction. Montants inventés.
 */
import { describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  journal: vi.fn(async (_a: { data: Record<string, unknown> }) => ({})),
  facture: vi.fn(async (_a: { data: { id: string } }) => ({})),
  prevenir: vi.fn(),
}));
vi.mock("@/lib/prisma", () => {
  const prisma = {
    commissionApporteur: {
      findMany: async () => [
        {
          id: "c1",
          apporteurId: "a1",
          statut: "due",
          montantCents: 7_000,
          factureId: "p1",
          apporteur: { prenom: "Alex", nom: "Essai" },
        },
      ],
      count: async () => 1,
    },
    challengePrime: { findMany: async () => [] },
    challengePrimeVersement: { findMany: async () => [] },
    challengeApporteur: { findMany: async () => [] },
    apporteurFactureRecue: { count: async () => 0, create: m.facture },
    activityLog: { create: m.journal },
    $executeRaw: async () => 1,
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn(prisma),
  };
  return { prisma };
});
vi.mock("../tva-pieces", () => ({
  figerPiece: vi.fn(),
  regimeApplicableAu: async () => ({ regimeTva: "franchise_293b", numeroTva: null }),
}));
vi.mock("../facture-recue-regles", async (orig) => ({
  ...(await orig<typeof import("../facture-recue-regles")>()),
  controlerSaisie: () => null,
}));
vi.mock("@/lib/r2-storage", () => ({
  isR2Configured: () => true,
  uploadToR2: async () => undefined,
}));
vi.mock("@/server/pieces/depot-controle", async (orig) => ({
  ...(await orig<typeof import("@/server/pieces/depot-controle")>()),
  chiffrerPieceAuRepos: () => Buffer.from("chiffre"),
  controlerPiece: async () => ({
    ok: true,
    aControler: true,
    typeMime: "application/pdf",
    taille: 5,
    sha256: "a".repeat(64),
    octets: new Uint8Array([37, 80, 68, 70, 45]),
    nomFichier: "facture.pdf",
  }),
}));
vi.mock("@/server/securite/fichiers-a-controler", async (orig) => ({
  ...(await orig<typeof import("@/server/securite/fichiers-a-controler")>()),
  prevenirFichierAControler: m.prevenir,
}));

import { enregistrerFacture } from "../facture-recue";

describe("facture reçue, antivirus muet", () => {
  it("la marque porte l'identifiant de la facture et l'équipe est prévenue", async () => {
    const r = await enregistrerFacture({
      apporteurId: "a1",
      commissionIds: ["c1"],
      saisie: {
        numero: "F-1",
        dateFacture: "2027-01-10",
        recueLe: "2027-01-11",
        totalHtCents: 7_000,
        totalTvaCents: 0,
        totalTtcCents: 7_000,
      },
      fichier: { nom: "f.pdf", octets: Buffer.from("%PDF- essai") },
      adminId: "adm-1",
      alerterAntivirusIndisponible: () => {},
    });
    expect(r).toMatchObject({ ok: true });
    expect(m.journal.mock.calls.map((c) => c[0].data)).toContainEqual(
      expect.objectContaining({
        action: "securite.fichier.a_controler",
        targetType: "ApporteurFactureRecue",
        targetId: m.facture.mock.calls[0]![0].data.id,
      }),
    );
    expect(m.prevenir).toHaveBeenCalledWith("ApporteurFactureRecue");
  });
});
