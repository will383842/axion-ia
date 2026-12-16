import { beforeEach, describe, expect, it, vi } from "vitest";

// Lot 39, PR 3 : un Kbis déposé avant la signature n'est pas une « pièce de vigilance ».
const h = vi.hoisted(() => ({ piece: vi.fn(), enqueue: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: { pieceApporteur: { findUnique: (...a: unknown[]) => h.piece(...a) } },
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string | null) => v }));
vi.mock("@/lib/destinataires-internes", () => ({
  destinataireAlertesInternes: () => "ops@exemple.fr",
}));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: (...a: unknown[]) => h.enqueue(...a) }));
vi.mock("../commissions", () => ({ dejaEnvoye: vi.fn(async () => false) }));

import { alerterPieceVigilance } from "../alerte-vigilance";

const piece = (type: string, statutApporteur: string) => ({
  id: "p1",
  type,
  statut: "deposee",
  deposeeAt: new Date("2026-12-02T10:00:00Z"),
  apporteurId: "a1",
  apporteur: { prenom: "Claire", nom: "Martin", statut: statutApporteur },
});

beforeEach(() => {
  vi.clearAllMocks();
  h.enqueue.mockResolvedValue({ enqueued: true });
});

describe("titre de l'alerte de dépôt", () => {
  it.each(["a_verifier", "dossier_en_cours", "a_completer"])(
    "Kbis déposé à l'état %s : titre « Kbis déposé », pas « Pièce de vigilance »",
    async (statut) => {
      h.piece.mockResolvedValue(piece("immatriculation", statut));
      await alerterPieceVigilance("p1");
      const charge = h.enqueue.mock.calls[0]![3];
      expect(charge.titre).toBe("Kbis déposé : Claire Martin");
      expect(charge.code).toBe("apporteur_kbis_depose");
      expect(JSON.stringify(charge)).not.toContain("vigilance");
    },
  );

  it("extrait d'immatriculation après la signature : reste une pièce de vigilance", async () => {
    h.piece.mockResolvedValue(piece("immatriculation", "signe"));
    await alerterPieceVigilance("p1");
    expect(h.enqueue.mock.calls[0]![3].titre).toBe("Pièce de vigilance déposée : Claire Martin");
  });

  it("attestation URSSAF : inchangée", async () => {
    h.piece.mockResolvedValue(piece("vigilance", "signe"));
    await alerterPieceVigilance("p1");
    expect(h.enqueue.mock.calls[0]![3].code).toBe("apporteur_piece_vigilance_deposee");
  });
});
