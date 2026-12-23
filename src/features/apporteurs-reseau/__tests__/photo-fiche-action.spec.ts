// @vitest-environment node
// Photo de l'apporteur : droits côté serveur (voir les données personnelles), pas d'IDOR.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const m = vi.hoisted(() => ({
  auth: vi.fn(),
  deposer: vi.fn(),
  fiche: vi.fn(),
  log: vi.fn(),
  pii: vi.fn(),
  engager: vi.fn(),
}));
vi.mock("@/auth", () => ({ auth: m.auth }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: { findUnique: m.fiche },
    apporteurChangementIban: { count: vi.fn() },
    activityLog: { create: m.log },
  },
}));
vi.mock("../donnees", () => ({ deposerPiece: m.deposer }));
vi.mock("@/server/auth/habilitations", () => ({
  peutEngager: m.engager,
  peutOuvrirDossierApporteur: m.pii,
}));

import { deposerPieceAdminAction } from "../actions-apporteurs";

const ADMIN = "11111111-1111-4111-8111-111111111111";
const APP = "33333333-3333-4333-8333-333333333333";
const AUTRE = "44444444-4444-4444-8444-444444444444";

function form(id = APP, type = "photo") {
  const fd = new FormData();
  fd.set("id", id);
  fd.set("type", type);
  fd.set("fichier", new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], "p.jpg"));
  return fd;
}

beforeEach(() => {
  vi.clearAllMocks();
  m.auth.mockResolvedValue({ user: { id: ADMIN, role: "admin" } });
  m.engager.mockReturnValue(true);
  m.pii.mockReturnValue(true);
  m.fiche.mockImplementation(async ({ where }: { where: { id: string } }) =>
    where.id === APP ? { id: APP } : null,
  );
  m.deposer.mockResolvedValue({ ok: true, pieceId: "p1" });
});

describe("dépôt de la photo par l'action", () => {
  it("admin qui voit les données personnelles : déposée sous le type photo", async () => {
    expect((await deposerPieceAdminAction(form())).ok).toBe(true);
    expect(m.deposer.mock.calls[0]![0]).toBe(APP);
    expect(m.deposer.mock.calls[0]![1]).toBe("photo");
  });

  it("sans droit PII : refus, aucune lecture de fiche ni écriture", async () => {
    // Vrai rôle refusé : droit d'engager (exigerAdmin) accordé à tort, mais pas de lecture des PII.
    m.auth.mockResolvedValue({ user: { id: ADMIN, role: "secretaire" } });
    m.pii.mockImplementation((role: string) => role === "admin");
    const r = await deposerPieceAdminAction(form());
    expect(r.ok).toBe(false);
    expect(m.fiche).not.toHaveBeenCalled();
    expect(m.deposer).not.toHaveBeenCalled();
    expect(m.log).not.toHaveBeenCalled();
  });

  it("succès photo : « Photo enregistrée. », sans « à vérifier »", async () => {
    const r = await deposerPieceAdminAction(form());
    expect(r).toEqual({ ok: true, message: "Photo enregistrée." });
  });

  it("sans session : refus", async () => {
    m.auth.mockResolvedValue(null);
    expect((await deposerPieceAdminAction(form())).ok).toBe(false);
    expect(m.deposer).not.toHaveBeenCalled();
  });

  it("IDOR : un identifiant d'un autre apporteur inconnu ou forgé ne dépose rien", async () => {
    expect((await deposerPieceAdminAction(form(AUTRE))).ok).toBe(false);
    expect((await deposerPieceAdminAction(form("pas-un-uuid"))).ok).toBe(false);
    expect(m.deposer).not.toHaveBeenCalled();
  });

  it("le dépôt est lié à la fiche relue par l'identifiant : jamais un autre dossier", async () => {
    await deposerPieceAdminAction(form());
    expect(m.fiche.mock.calls[0]![0].where).toEqual({ id: APP });
    expect(m.deposer.mock.calls[0]![0]).toBe(APP);
  });

  it("le journal ne porte ni nom de fichier ni contenu", async () => {
    await deposerPieceAdminAction(form());
    const ligne = JSON.stringify(m.log.mock.calls[0]![0].data);
    expect(ligne).not.toContain("p.jpg");
  });
});
