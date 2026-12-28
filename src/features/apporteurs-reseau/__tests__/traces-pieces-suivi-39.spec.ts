// @vitest-environment node
// Chantier 39 : C4 (trace du jugement), C12 (suivi de la demande), C13 (pièces à juger).
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const m = vi.hoisted(() => ({
  auth: vi.fn(),
  piece: vi.fn(),
  log: vi.fn(),
  signaler: vi.fn(),
  juger: vi.fn(),
  emailFirst: vi.fn(),
  groupBy: vi.fn(),
  apporteurs: vi.fn(),
}));
vi.mock("@/auth", () => ({ auth: m.auth }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    pieceApporteur: { findFirst: m.piece, groupBy: m.groupBy },
    activityLog: { create: m.log },
    emailLog: { findFirst: m.emailFirst },
    apporteurReseau: { findMany: m.apporteurs },
  },
}));
vi.mock("../signaler", () => ({ signalerErreurReseau: m.signaler }));
vi.mock("../verification", async (orig) => ({
  ...(await orig<typeof import("../verification")>()),
  jugerPiece: m.juger,
}));
vi.mock("../commissions", async (orig) => ({
  ...(await orig<typeof import("../commissions")>()),
  libererSiPiecesValides: vi.fn(),
}));
vi.mock("../retrait", () => ({ idsRetires: async () => new Set<string>() }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v }));

import { jugerPieceAction } from "../actions-apporteurs";
import { lireSuiviDemandePieces } from "../suivi-envoi-contrat";
import { listerApporteurs } from "../requetes-console";

const ADMIN = "11111111-1111-4111-8111-111111111111";
const APP = "33333333-3333-4333-8333-333333333333";
const PIECE = "44444444-4444-4444-8444-444444444444";

beforeEach(() => {
  vi.clearAllMocks();
  m.auth.mockResolvedValue({ user: { id: ADMIN, role: "admin" } });
  m.piece.mockResolvedValue({ id: PIECE, type: "identite", nomFichier: "dupont-cni.jpg" });
  m.juger.mockResolvedValue({ ok: true });
  m.log.mockResolvedValue({});
  delete process.env.DATABASE_URL;
});

describe("C4 : trace du jugement", () => {
  it("trace pieceId, type, verdict, motif, avec l'admin, sans donnée personnelle", async () => {
    const r = await jugerPieceAction({
      apporteurId: APP,
      pieceId: PIECE,
      verdict: "a_retransmettre",
      motif: "illisible",
    });
    expect(r.ok).toBe(true);
    const arg = m.log.mock.calls[0]![0].data;
    expect(arg).toMatchObject({
      adminUserId: ADMIN,
      action: "apporteur_reseau.piece_jugee",
      targetType: "apporteur_reseau",
      targetId: APP,
      changes: { pieceId: PIECE, type: "identite", verdict: "a_retransmettre", motif: "illisible" },
    });
    expect(JSON.stringify(arg)).not.toMatch(/dupont|\.jpg|nomFichier/i);
  });

  it("identifiants en MAJUSCULES : la trace les enregistre en minuscules", async () => {
    // Des chiffres seuls ne changent pas en majuscules : ces identifiants portent des lettres a-f.
    const appMin = "abcdef12-3456-4789-8abc-def123456789";
    const pieceMin = "fedcba98-7654-4321-8fed-cba987654321";
    m.piece.mockResolvedValue({ id: pieceMin, type: "identite", nomFichier: "dupont-cni.jpg" });
    await jugerPieceAction({
      apporteurId: appMin.toUpperCase(),
      pieceId: pieceMin.toUpperCase(),
      verdict: "conforme",
      motif: null,
    });
    const arg = m.log.mock.calls[0]![0].data;
    expect(arg.targetId).toBe(appMin);
    expect(arg.changes.pieceId).toBe(pieceMin);
  });

  it("conforme : motif nul", async () => {
    await jugerPieceAction({ apporteurId: APP, pieceId: PIECE, verdict: "conforme", motif: "x" });
    expect(m.log.mock.calls[0]![0].data.changes.motif).toBeNull();
  });

  it("l'échec du journal n'empêche pas le jugement et est signalé", async () => {
    m.log.mockRejectedValue(new Error("base indisponible"));
    const r = await jugerPieceAction({
      apporteurId: APP,
      pieceId: PIECE,
      verdict: "conforme",
      motif: null,
    });
    expect(r.ok).toBe(true);
    expect(m.signaler).toHaveBeenCalled();
  });

  it("jugement refusé : rien n'est tracé", async () => {
    m.juger.mockResolvedValue({ ok: false, message: "Choisissez un motif." });
    await jugerPieceAction({
      apporteurId: APP,
      pieceId: PIECE,
      verdict: "a_retransmettre",
      motif: null,
    });
    expect(m.log).not.toHaveBeenCalled();
  });
});

describe("C12 : suivi de la demande de pièces", () => {
  const ligne = (status: string) => ({ id: "log1", status, createdAt: new Date("2026-12-01") });
  it.each([
    ["sent", "envoyee"],
    ["failed", "echec"],
    ["pending", "en_attente"],
    ["bounced", "rejetee"],
    ["cancelled", "annulee"],
  ])("statut %s -> %s, avec l'identifiant du journal", async (status, etat) => {
    m.emailFirst.mockResolvedValue(ligne(status));
    expect(await lireSuiviDemandePieces(APP)).toMatchObject({ etat, emailLogId: "log1" });
  });
  it("aucune ligne : null", async () => {
    m.emailFirst.mockResolvedValue(null);
    expect(await lireSuiviDemandePieces(APP)).toBeNull();
  });
});

describe("C13 : pièces à juger dans la liste", () => {
  it("UNE requête groupée, la même définition que « À traiter »", async () => {
    m.apporteurs.mockResolvedValue(
      ["a1", "a2"].map((id) => ({
        id,
        prenom: "P",
        nom: "N",
        statut: "a_verifier",
        denomination: null,
        creeAt: new Date(),
        signeParSocieteAt: null,
        _count: { presentations: 0 },
        commissions: [],
      })),
    );
    m.groupBy.mockResolvedValue([{ apporteurId: "a1", _count: { _all: 3 } }]);
    process.env.DATABASE_URL = "postgresql://x";
    const l = await listerApporteurs({});
    expect(m.groupBy).toHaveBeenCalledTimes(1);
    expect(m.groupBy.mock.calls[0]![0].where).toMatchObject({
      statut: "deposee",
      remplaceeAt: null,
      purgeeAt: null,
      type: { in: ["vigilance", "immatriculation"] },
      apporteur: { effaceLe: null, statut: "signe" },
      apporteurId: { in: ["a1", "a2"] },
    });
    expect(l.map((x) => x.piecesAJuger)).toEqual([3, 0]);
  });
});
