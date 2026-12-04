// B3 : le dépôt admin garde l'ancienne version, pose le déposant, reste « à vérifier », n'alerte pas.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const m = vi.hoisted(() => {
  const tx = {
    apporteurReseau: { findUnique: async () => ({ statut: "signe" }) },
    pieceApporteur: {
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      create: vi.fn().mockResolvedValue({ id: "nouvelle" }),
      deleteMany: vi.fn(),
    },
    pieceApporteurContenu: { create: vi.fn(), deleteMany: vi.fn() },
  };
  return {
    tx,
    prisma: {
      $transaction: vi.fn(async (f: (t: typeof tx) => unknown) => f(tx)),
      apporteurReseau: { findUnique: vi.fn() },
    },
    controle: vi.fn(),
    alerteVigilance: vi.fn(),
    alerteInterne: vi.fn(),
  };
});
vi.mock("@/lib/prisma", () => ({ prisma: m.prisma }));
vi.mock("@/server/pieces/depot-controle", async (orig) => ({
  ...(await orig<object>()),
  controlerPiece: m.controle,
}));
vi.mock("../alerte-vigilance", () => ({ alerterPieceVigilance: m.alerteVigilance }));
vi.mock("../alerte-interne", () => ({ alerteInterne: m.alerteInterne }));
vi.mock("../pieces-chiffrement", () => ({ chiffrerContenuPiece: (b: Uint8Array) => b }));

import { deposerPiece } from "../donnees";

const ok = {
  ok: true,
  nomFichier: "carte.jpg",
  typeMime: "image/jpeg",
  taille: 3,
  sha256: "a".repeat(64),
  octets: new Uint8Array([1, 2, 3]),
};
const admin = { adminId: "11111111-1111-4111-8111-111111111111" };

beforeEach(() => {
  vi.clearAllMocks();
  m.controle.mockResolvedValue(ok);
});

describe("deposerPiece par un administrateur", () => {
  it("remplace sans effacer : l'ancienne est marquée remplacée, rien n'est supprimé", async () => {
    const r = await deposerPiece("app", "identite", "carte.jpg", ok.octets, null, admin);
    expect(r).toEqual({ ok: true, pieceId: "nouvelle", remplacees: 1 });
    expect(m.tx.pieceApporteur.updateMany.mock.calls[0]![0].data).toHaveProperty("remplaceeAt");
    expect(m.tx.pieceApporteur.deleteMany).not.toHaveBeenCalled();
    expect(m.tx.pieceApporteurContenu.deleteMany).not.toHaveBeenCalled();
    const data = m.tx.pieceApporteur.create.mock.calls[0]![0].data;
    expect(data.deposeeParAdminId).toBe(admin.adminId);
    expect(data).not.toHaveProperty("statut"); // défaut « deposee » : jamais « conforme »
  });

  it("pipeline commun : le contrôle est appelé en mode photos mobiles, un refus n'écrit rien", async () => {
    m.controle.mockResolvedValue({ ok: false, message: "antivirus" });
    const r = await deposerPiece("app", "rib", "x.pdf", ok.octets, null, admin);
    expect(r.ok).toBe(false);
    expect(m.controle.mock.calls[0]![2]).toMatchObject({ photosMobile: true });
    expect(m.prisma.$transaction).not.toHaveBeenCalled();
  });

  it("« autre » : plusieurs coexistent, seule la pièce visée est remplacée, libellé posé", async () => {
    await deposerPiece("app", "autre", "p.pdf", ok.octets, null, {
      ...admin,
      libelle: "Procuration",
    });
    expect(m.tx.pieceApporteur.updateMany).not.toHaveBeenCalled();
    expect(m.tx.pieceApporteur.create.mock.calls[0]![0].data.libelle).toBe("Procuration");

    await deposerPiece("app", "autre", "p.pdf", ok.octets, null, {
      ...admin,
      libelle: "Procuration",
      remplaceId: "22222222-2222-4222-8222-222222222222",
    });
    expect(m.tx.pieceApporteur.updateMany.mock.calls[0]![0].where).toMatchObject({
      id: "22222222-2222-4222-8222-222222222222",
      apporteurId: "app",
      type: "autre",
    });
  });

  it("aucune alerte (vigilance, Kbis, redépôt) quand l'admin dépose", async () => {
    await deposerPiece("app", "immatriculation", "k.pdf", ok.octets, null, admin);
    await deposerPiece("app", "identite", "c.jpg", ok.octets, null, admin);
    expect(m.alerteVigilance).not.toHaveBeenCalled();
    expect(m.alerteInterne).not.toHaveBeenCalled();
  });

  it("premier dépôt : aucune pièce remplacée (remplacees = 0)", async () => {
    m.tx.pieceApporteur.updateMany.mockResolvedValueOnce({ count: 0 });
    const r = await deposerPiece("app", "identite", "carte.jpg", ok.octets, null, admin);
    expect(r).toEqual({ ok: true, pieceId: "nouvelle", remplacees: 0 });
    m.tx.pieceApporteur.create.mockClear();
    const r2 = await deposerPiece("app", "autre", "p.pdf", ok.octets, null, {
      ...admin,
      libelle: "Procuration",
    });
    expect(r2).toMatchObject({ ok: true, remplacees: 0 });
  });

  it("pièce « autre » à remplacer introuvable : réponse propre, rien n'est créé, pas d'exception", async () => {
    m.tx.pieceApporteur.updateMany.mockResolvedValueOnce({ count: 0 });
    const r = await deposerPiece("app", "autre", "p.pdf", ok.octets, null, {
      ...admin,
      libelle: "Procuration",
      remplaceId: "22222222-2222-4222-8222-222222222222",
    });
    expect(r).toEqual({ ok: false, message: "Pièce à remplacer introuvable." });
    expect(m.tx.pieceApporteur.create).not.toHaveBeenCalled();
  });
});
