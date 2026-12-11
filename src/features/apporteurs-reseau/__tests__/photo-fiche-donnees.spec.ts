// Photo de l'apporteur (B3 bis) : même circuit que les pièces, formats et taille propres, historique gardé,
// et aucun effet sur le dossier (lecture du dossier, complétude, relances).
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
      apporteurAvenant: { findMany: vi.fn().mockResolvedValue([]) },
      pieceApporteur: { findFirst: vi.fn() },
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
vi.mock("../siret-apporteur", () => ({ siretDe: vi.fn().mockResolvedValue(null) }));
vi.mock("../alerte-interne", () => ({ alerteInterne: m.alerteInterne }));
vi.mock("../pieces-chiffrement", () => ({
  chiffrerContenuPiece: (b: Uint8Array) => b,
  lireContenuPiece: (b: Uint8Array) => b,
}));

import { deposerPiece, lireDossier } from "../donnees";
import { lireOctetsPiece, lirePhotoCourante } from "../requetes-console";
import {
  PIECES_FACULTATIVES,
  PIECES_POUR_SIGNER,
  PIECES_VIGILANCE,
  LIBELLE_PIECE,
} from "../regles-dossier";
import { piecesARenvoyer, typesDeposes } from "../signature-regles";

// Images générées en mémoire : octets magiques seulement, aucune vraie photo.
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const WEBP = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
const PDF = new TextEncoder().encode("%PDF-1.4 faux");
const admin = { adminId: "11111111-1111-4111-8111-111111111111" };
const ok = {
  ok: true,
  nomFichier: "photo.jpg",
  typeMime: "image/jpeg",
  taille: 12,
  sha256: "a".repeat(64),
  octets: JPEG,
};

beforeEach(() => {
  vi.clearAllMocks();
  m.controle.mockResolvedValue(ok);
});

describe("dépôt de la photo", () => {
  it.each([
    ["JPEG", JPEG],
    ["PNG", PNG],
    ["WebP", WEBP],
  ])("%s accepté : pièce de type photo, à vérifier, sans alerte", async (_n, octets) => {
    const r = await deposerPiece("app", "photo", "photo.jpg", octets, null, admin);
    expect(r).toEqual({ ok: true, pieceId: "nouvelle", remplacees: 1 });
    const data = m.tx.pieceApporteur.create.mock.calls[0]![0].data;
    expect(data).toMatchObject({ type: "photo", deposeeParAdminId: admin.adminId, libelle: null });
    expect(m.alerteVigilance).not.toHaveBeenCalled();
    expect(m.alerteInterne).not.toHaveBeenCalled();
  });

  it("mauvais type refusé : PDF, faux .jpg aux octets de PDF, HEIC, texte, fichier vide", async () => {
    const heic = new Uint8Array([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63]);
    for (const octets of [PDF, heic, new TextEncoder().encode("<svg/>"), new Uint8Array(0)]) {
      const r = await deposerPiece("app", "photo", "photo.jpg", octets, null, admin);
      expect(r.ok).toBe(false);
    }
    expect(m.controle).not.toHaveBeenCalled();
    expect(m.prisma.$transaction).not.toHaveBeenCalled();
  });

  it("plus de 10 Mo refusé avant tout traitement", async () => {
    const gros = new Uint8Array(10 * 1024 * 1024 + 1);
    gros.set(JPEG);
    expect((await deposerPiece("app", "photo", "p.jpg", gros, null, admin)).ok).toBe(false);
    expect(m.controle).not.toHaveBeenCalled();
  });

  it("remplacer garde l'ancienne : marquée remplacée, rien supprimé", async () => {
    await deposerPiece("app", "photo", "neuve.jpg", JPEG, null, admin);
    const maj = m.tx.pieceApporteur.updateMany.mock.calls[0]![0];
    expect(maj.where).toMatchObject({ apporteurId: "app", type: "photo", remplaceeAt: null });
    expect(maj.data).toHaveProperty("remplaceeAt");
    expect(m.tx.pieceApporteur.deleteMany).not.toHaveBeenCalled();
    expect(m.tx.pieceApporteurContenu.deleteMany).not.toHaveBeenCalled();
  });

  it("même circuit : contrôle commun (antivirus, conversion), contenu chiffré écrit", async () => {
    await deposerPiece("app", "photo", "p.jpg", JPEG, null, admin);
    expect(m.controle.mock.calls[0]![2]).toMatchObject({ photosMobile: true });
    expect(m.tx.pieceApporteurContenu.create).toHaveBeenCalledTimes(1);
  });
});

describe("la photo n'est pas une pièce du dossier", () => {
  it("lireDossier ne la lit pas (complétude, décision, relances, e-mails ne la voient jamais)", async () => {
    const ligne = (id: string, type: string) => ({
      id,
      type,
      libelle: null,
      statut: "deposee",
      motif: null,
      nomFichier: "f.pdf",
      deposeeAt: new Date(),
    });
    m.prisma.apporteurReseau.findUnique.mockResolvedValue({
      id: "app",
      iban: null,
      pieces: [ligne("p1", "rib"), ligne("p2", "photo")],
    });
    const vue = await lireDossier("app");
    const sel = m.prisma.apporteurReseau.findUnique.mock.calls[0]![0].include.pieces;
    // Jamais la valeur « photo » envoyée à Postgres (base pas encore migrée) : filtre après lecture.
    expect(JSON.stringify(sel.where)).not.toContain("photo");
    expect(sel.where).toMatchObject({ remplaceeAt: null });
    expect(vue?.pieces.map((p) => p.id)).toEqual(["p1"]);
  });

  it("aucune liste de pièces exigées, facultatives ou de vigilance ne la contient", () => {
    for (const l of [PIECES_POUR_SIGNER, PIECES_FACULTATIVES, PIECES_VIGILANCE])
      expect(l as readonly string[]).not.toContain("photo");
    expect(LIBELLE_PIECE.photo).toBeTruthy();
  });

  it("pièces à renvoyer et pièces déposées : identiques avec ou sans photo", () => {
    const base = [
      { type: "identite" as const, statut: "conforme" as const },
      { type: "rib" as const, statut: "a_retransmettre" as const },
    ];
    const avec = [...base, { type: "photo" as never, statut: "deposee" as const }];
    expect(piecesARenvoyer({ pieces: avec, registreIndisponible: false })).toEqual(
      piecesARenvoyer({ pieces: base, registreIndisponible: false }),
    );
    expect(typesDeposes(avec as never)).toEqual([...typesDeposes(base as never), "photo"]);
  });
});

describe("lecture de la photo", () => {
  it("lirePhotoCourante : cette fiche seulement, version courante non effacée", async () => {
    m.prisma.pieceApporteur.findFirst.mockResolvedValue({ id: "p1" });
    expect(await lirePhotoCourante("app")).toEqual({ id: "p1" });
    expect(m.prisma.pieceApporteur.findFirst.mock.calls[0]![0].where).toEqual({
      apporteurId: "app",
      type: "photo",
      remplaceeAt: null,
      purgeeAt: null,
    });
  });

  it("IDOR : l'octet n'est lu que pour le couple (pièce, apporteur)", async () => {
    m.prisma.pieceApporteur.findFirst.mockResolvedValue(null);
    expect(await lireOctetsPiece("autre-apporteur", "p1")).toBeNull();
    expect(m.prisma.pieceApporteur.findFirst.mock.calls[0]![0].where).toEqual({
      id: "p1",
      apporteurId: "autre-apporteur",
    });
  });
});
