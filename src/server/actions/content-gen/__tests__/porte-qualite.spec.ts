/**
 * Porte qualité — redirections des Server Actions du coupe-circuit (Q13).
 *
 * Un retour sans « ? » (`/…/porte-qualite` puis `&etat=ok`) produisait une URL
 * 404. Ces tests verrouillent l'URL exacte en cas de succès comme de refus.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

const {
  redirectMock,
  revalidatePathMock,
  requireAdminMock,
  requireAdminWriteRateLimitedMock,
  releverPlafondSecuriteMock,
  rearmerCoupeCircuitMock,
  enregistrerActionManuelleMock,
} = vi.hoisted(() => ({
  redirectMock: vi.fn((url: string): never => {
    throw new Error(`REDIRECT:${url}`);
  }),
  revalidatePathMock: vi.fn(),
  requireAdminMock: vi.fn(),
  requireAdminWriteRateLimitedMock: vi.fn(),
  releverPlafondSecuriteMock: vi.fn(),
  rearmerCoupeCircuitMock: vi.fn(),
  enregistrerActionManuelleMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({ redirect: redirectMock }));
vi.mock("next/cache", () => ({ revalidatePath: revalidatePathMock }));
vi.mock("../_auth", () => ({
  requireAdmin: requireAdminMock,
  requireAdminWriteRateLimited: requireAdminWriteRateLimitedMock,
}));
vi.mock("../_settings", () => ({ writeContentGenConfig: vi.fn() }));
vi.mock("@/server/content-gen/config-store", () => ({
  readContentGenConfigDirect: vi.fn(async () => ({})),
}));
vi.mock("@/server/content-gen/porte-qualite-io", () => ({
  lireVuePorte: vi.fn(),
  lireVueReglagesJournal: vi.fn(),
}));
vi.mock("@/server/content-gen/porte-qualite-coupe-circuit-io", () => ({
  lireVueCoupeCircuitIo: vi.fn(),
  releverPlafondSecurite: releverPlafondSecuriteMock,
  rearmerCoupeCircuit: rearmerCoupeCircuitMock,
  enregistrerActionManuelle: enregistrerActionManuelleMock,
}));

const { releverPlafondSecuriteAction, rearmerCoupeCircuitAction, enregistrerActionManuelleAction } =
  await import("../porte-qualite");

const BASE = "/fr/admin/content-gen/porte-qualite";

/** Exécute l'action et renvoie l'URL passée à `redirect` (qui lève pour arrêter). */
async function urlDeRedirection(action: Promise<void>): Promise<string> {
  try {
    await action;
  } catch (e) {
    if (e instanceof Error && e.message.startsWith("REDIRECT:")) {
      return e.message.slice("REDIRECT:".length);
    }
    throw e;
  }
  throw new Error("aucune redirection");
}

beforeEach(() => {
  vi.clearAllMocks();
  process.env.ADMIN_URL_PREFIX = "admin";
  requireAdminWriteRateLimitedMock.mockResolvedValue({
    userId: "u-42",
    email: "will@axion-ia.com",
    role: "admin",
  });
  releverPlafondSecuriteMock.mockResolvedValue({ ok: true, plafond: 4 });
  rearmerCoupeCircuitMock.mockResolvedValue({ ok: true });
  enregistrerActionManuelleMock.mockResolvedValue({ ok: true });
});

describe("retours de la porte qualité : URL valide, jamais 404", () => {
  it("relèvement réussi : redirige vers l'onglet Vue avec etat=ok", async () => {
    const url = await urlDeRedirection(releverPlafondSecuriteAction());

    expect(url).toBe(`${BASE}?onglet=vue&etat=ok`);
    expect(releverPlafondSecuriteMock).toHaveBeenCalledWith("u-42");
    expect(revalidatePathMock).toHaveBeenCalledWith(`${BASE}?onglet=vue`);
  });

  it("relèvement refusé : redirige vers l'onglet Vue avec erreur encodée", async () => {
    releverPlafondSecuriteMock.mockResolvedValue({ ok: false, raison: "Refus simple." });

    const url = await urlDeRedirection(releverPlafondSecuriteAction());

    expect(url).toBe(`${BASE}?onglet=vue&erreur=Refus+simple.`);
    expect(revalidatePathMock).not.toHaveBeenCalled();
  });

  it("réarmement réussi : redirige vers l'onglet Vue avec etat=ok", async () => {
    const url = await urlDeRedirection(rearmerCoupeCircuitAction());

    expect(url).toBe(`${BASE}?onglet=vue&etat=ok`);
    expect(rearmerCoupeCircuitMock).toHaveBeenCalledWith("u-42");
  });

  it("réarmement refusé : redirige avec l'erreur, sans revalider", async () => {
    rearmerCoupeCircuitMock.mockResolvedValue({ ok: false, raison: "Porte éteinte." });

    const url = await urlDeRedirection(rearmerCoupeCircuitAction());

    expect(url).toBe(`${BASE}?onglet=vue&erreur=Porte+%C3%A9teinte.`);
  });

  it("action manuelle introduite par l'utilisateur admin (userId), succès puis refus", async () => {
    const formData = new FormData();
    formData.set("action", "aucune");

    const succes = await urlDeRedirection(enregistrerActionManuelleAction(formData));

    expect(succes).toBe(`${BASE}?onglet=vue&etat=ok`);
    expect(enregistrerActionManuelleMock).toHaveBeenCalledWith({
      acteur: "u-42",
      signalee: false,
      note: null,
    });

    const invalide = new FormData();
    invalide.set("action", "inconnue");
    const refus = await urlDeRedirection(enregistrerActionManuelleAction(invalide));

    expect(refus).toBe(`${BASE}?onglet=vue&erreur=Action+manuelle+inconnue.`);
    expect(enregistrerActionManuelleMock).toHaveBeenCalledTimes(1);
  });
});
