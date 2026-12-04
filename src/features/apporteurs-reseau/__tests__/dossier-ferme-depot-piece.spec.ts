// @vitest-environment node
// Règle 1 (Williams, 04/12/2026) : dossier fermé verrouillé côté SERVEUR, avant toute écriture.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const m = vi.hoisted(() => ({
  auth: vi.fn(),
  deposer: vi.fn(),
  log: vi.fn(),
  fiche: vi.fn(),
  changements: vi.fn(),
}));
vi.mock("@/auth", () => ({ auth: m.auth }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: { findUnique: m.fiche },
    apporteurChangementIban: { count: m.changements },
    activityLog: { create: m.log },
  },
}));
vi.mock("../donnees", () => ({ deposerPiece: m.deposer }));

import { deposerPieceAdminAction } from "../actions-apporteurs";

const ADMIN = "11111111-1111-4111-8111-111111111111";
const APP = "33333333-3333-4333-8333-333333333333";
const MESSAGE = "Ce dossier est fermé : on ne peut plus y ajouter de pièce.";

function form() {
  const fd = new FormData();
  fd.set("id", APP);
  fd.set("type", "identite");
  fd.set("fichier", new File(["abc"], "piece.jpg"));
  return fd;
}

beforeEach(() => {
  vi.clearAllMocks();
  m.auth.mockResolvedValue({ user: { id: ADMIN, role: "admin" } });
  m.changements.mockResolvedValue(0);
  m.deposer.mockResolvedValue({ ok: true, pieceId: "p1", remplacees: 0 });
});

describe("dépôt d'une pièce sur un dossier fermé", () => {
  it.each(["refuse", "resilie"])("dossier %s : refus, aucune écriture", async (statut) => {
    m.fiche.mockResolvedValue({ id: APP, statut });
    const r = await deposerPieceAdminAction(form());
    expect(r).toEqual({ ok: false, message: MESSAGE });
    expect(m.deposer).not.toHaveBeenCalled();
    expect(m.log).not.toHaveBeenCalled();
  });

  it("dossier résilié + attestation de vigilance : accepté (commissions encore dues)", async () => {
    m.fiche.mockResolvedValue({ id: APP, statut: "resilie" });
    const fd = form();
    fd.set("type", "vigilance");
    fd.set("dateDelivrance", new Date().toISOString().slice(0, 10));
    const r = await deposerPieceAdminAction(fd);
    expect(r.ok).toBe(true);
    expect(m.deposer).toHaveBeenCalledTimes(1);
  });

  it.each(["dossier_en_cours", "a_verifier", "a_completer", "signe"])(
    "dossier %s (ouvert) : dépôt accepté",
    async (statut) => {
      m.fiche.mockResolvedValue({ id: APP, statut });
      const r = await deposerPieceAdminAction(form());
      expect(r.ok).toBe(true);
      expect(m.deposer).toHaveBeenCalledTimes(1);
    },
  );
});
