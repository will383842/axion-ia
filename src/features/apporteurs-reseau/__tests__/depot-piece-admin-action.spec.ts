// @vitest-environment node
// B3 : droits côté serveur, pas d'IDOR, journal et Sentry sans nom de fichier ni libellé.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const m = vi.hoisted(() => ({
  auth: vi.fn(),
  deposer: vi.fn(),
  sentry: vi.fn(),
  log: vi.fn(),
  fiche: vi.fn(),
  changements: vi.fn(),
}));
vi.mock("@/auth", () => ({ auth: m.auth }));
vi.mock("@sentry/nextjs", () => ({ captureException: m.sentry }));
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
const NOM = "carte-identite-dupont.jpg";

function form(extra: Record<string, string> = {}, fichier: File | null = new File(["abc"], NOM)) {
  const fd = new FormData();
  fd.set("id", APP);
  fd.set("type", "identite");
  for (const [k, v] of Object.entries(extra)) fd.set(k, v);
  if (fichier) fd.set("fichier", fichier);
  return fd;
}

beforeEach(() => {
  vi.clearAllMocks();
  m.auth.mockResolvedValue({ user: { id: ADMIN, role: "admin" } });
  m.fiche.mockResolvedValue({ id: APP });
  m.changements.mockResolvedValue(0);
  m.deposer.mockResolvedValue({ ok: true, pieceId: "p1", remplacees: 0 });
});

describe("deposerPieceAdminAction", () => {
  it("sans session : refus, aucune écriture", async () => {
    m.auth.mockResolvedValue(null);
    const r = await deposerPieceAdminAction(form());
    expect(r.ok).toBe(false);
    expect(m.deposer).not.toHaveBeenCalled();
    expect(m.fiche).not.toHaveBeenCalled();
  });

  it("rôle non habilité : refus, aucune écriture", async () => {
    m.auth.mockResolvedValue({ user: { id: ADMIN, role: "reader" } });
    expect((await deposerPieceAdminAction(form())).ok).toBe(false);
    expect(m.deposer).not.toHaveBeenCalled();
  });

  it("identifiant forgé ou fiche inconnue : refus", async () => {
    expect((await deposerPieceAdminAction(form({ id: "pas-un-uuid" }))).ok).toBe(false);
    m.fiche.mockResolvedValue(null);
    expect((await deposerPieceAdminAction(form())).ok).toBe(false);
    expect(m.deposer).not.toHaveBeenCalled();
  });

  it("« autre » sans libellé : refus ; remplaceId sur un autre type : refus", async () => {
    expect((await deposerPieceAdminAction(form({ type: "autre" }))).ok).toBe(false);
    expect(
      (await deposerPieceAdminAction(form({ remplaceId: "22222222-2222-4222-8222-222222222222" })))
        .ok,
    ).toBe(false);
    expect(m.deposer).not.toHaveBeenCalled();
  });

  it("RIB refusé tant qu'un changement de compte est en cours (D6)", async () => {
    m.changements.mockResolvedValue(1);
    expect((await deposerPieceAdminAction(form({ type: "rib" }))).ok).toBe(false);
    expect(m.deposer).not.toHaveBeenCalled();
  });

  it("fichier trop lourd (26 Mo) refusé avant tout", async () => {
    const gros = new File([new Uint8Array(26 * 1024 * 1024)], "g.pdf");
    expect((await deposerPieceAdminAction(form({}, gros))).ok).toBe(false);
    expect(m.deposer).not.toHaveBeenCalled();
  });

  it("succès : déposant transmis, journal sans nom de fichier ni libellé", async () => {
    const r = await deposerPieceAdminAction(form({ type: "autre", libelle: "Procuration Dupont" }));
    expect(r.ok).toBe(true);
    expect(m.deposer.mock.calls[0]![5]).toMatchObject({
      adminId: ADMIN,
      libelle: "Procuration Dupont",
    });
    const ligne = m.log.mock.calls[0]![0].data;
    expect(ligne.action).toBe("apporteur_reseau.piece_deposee_admin");
    expect(ligne.adminUserId).toBe(ADMIN);
    expect(Object.keys(ligne.changes).sort()).toEqual(["pieceId", "remplace", "type"]);
    const json = JSON.stringify(ligne);
    expect(json).not.toContain("Dupont");
    expect(json).not.toContain(NOM);
  });

  it("échec : seul le nom de l'erreur part à Sentry, aucun nom ni libellé", async () => {
    const e = new Error(`échec sur ${NOM} (Procuration Dupont)`);
    e.name = "PrismaClientKnownRequestError";
    m.deposer.mockRejectedValue(e);
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const r = await deposerPieceAdminAction(form({ type: "autre", libelle: "Procuration Dupont" }));
    expect(r.ok).toBe(false);
    const envoye = JSON.stringify([
      (m.sentry.mock.calls[0]![0] as Error).message,
      (m.sentry.mock.calls[0]![0] as Error).stack,
      m.sentry.mock.calls[0]![1],
      spy.mock.calls,
    ]);
    expect(envoye).not.toContain("Dupont");
    expect(envoye).not.toContain(NOM);
    expect(envoye).toContain("PrismaClientKnownRequestError");
    spy.mockRestore();
  });

  it("journal : remplace vaut faux au premier dépôt, vrai si une pièce a été remplacée", async () => {
    await deposerPieceAdminAction(form());
    expect(m.log.mock.calls[0]![0].data.changes.remplace).toBe(false);
    m.deposer.mockResolvedValue({ ok: true, pieceId: "p2", remplacees: 1 });
    await deposerPieceAdminAction(form());
    expect(m.log.mock.calls[1]![0].data.changes.remplace).toBe(true);
  });

  it("le journal en échec n'annonce pas le dépôt en échec ; seul le nom de l'erreur part à Sentry", async () => {
    const e = new Error(`journal ${NOM}`);
    e.name = "PrismaClientKnownRequestError";
    m.log.mockRejectedValue(e);
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const r = await deposerPieceAdminAction(form());
    expect(r).toMatchObject({ ok: true });
    expect(m.sentry).toHaveBeenCalledTimes(1);
    const envoye = JSON.stringify([
      (m.sentry.mock.calls[0]![0] as Error).message,
      (m.sentry.mock.calls[0]![0] as Error).stack,
      m.sentry.mock.calls[0]![1],
      spy.mock.calls,
    ]);
    expect(envoye).not.toContain(NOM);
    expect(envoye).toContain("PrismaClientKnownRequestError");
    spy.mockRestore();
  });

  it("pièce à remplacer introuvable : le message propre remonte, sans Sentry ni journal", async () => {
    m.deposer.mockResolvedValue({ ok: false, message: "Pièce à remplacer introuvable." });
    const r = await deposerPieceAdminAction(form());
    expect(r).toEqual({ ok: false, message: "Pièce à remplacer introuvable." });
    expect(m.sentry).not.toHaveBeenCalled();
    expect(m.log).not.toHaveBeenCalled();
  });
});
