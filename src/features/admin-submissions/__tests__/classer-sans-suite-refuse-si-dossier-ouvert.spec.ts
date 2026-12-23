// « Classer sans suite » à la main : refusé tant qu'un dossier d'apporteur est ouvert, et le
// contrôle (qui lit la base) ne tourne JAMAIS avant la session (2026-12-07).

import { beforeEach, describe, expect, it, vi } from "vitest";

const authMock = vi.fn();
vi.mock("@/auth", () => ({ auth: () => authMock() }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), updateTag: vi.fn() }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: vi.fn() }));
vi.mock("@/lib/email/templates", () => ({ renderEmailTemplate: vi.fn() }));
vi.mock("@/features/commercial-application/relances-lead-apporteur", () => ({
  annulerRelancesLeadApporteur: vi.fn(),
}));
const refus = vi.fn();
vi.mock("@/features/admin-rendezvous/dossier-ouvert", () => ({
  refusSiDossierOuvert: (...a: unknown[]) => refus(...a),
}));
const appliquer = vi.fn();
vi.mock("../transitions", () => ({
  appliquerTransition: (...a: unknown[]) => appliquer(...a),
  marquerPretASigner: vi.fn(),
}));

import { classerSansSuiteAction } from "../reply-actions";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";

beforeEach(() => {
  vi.clearAllMocks();
  authMock.mockResolvedValue({ user: { id: "adm_1", role: "admin" } });
  refus.mockResolvedValue(null);
  appliquer.mockResolvedValue({ ok: true, relancesRetirees: 0 });
});

describe("classerSansSuiteAction", () => {
  it("🔴 sans session : aucune lecture du dossier, rien n'est classé", async () => {
    authMock.mockResolvedValue(null);
    const r = await classerSansSuiteAction(ID);
    expect(r.ok).toBe(false);
    expect(refus).not.toHaveBeenCalled();
    expect(appliquer).not.toHaveBeenCalled();
  });

  it("🔴 session mais rôle insuffisant : aucune lecture non plus", async () => {
    authMock.mockResolvedValue({ user: { id: "u", role: "viewer" } });
    await classerSansSuiteAction(ID);
    expect(refus).not.toHaveBeenCalled();
  });

  it("🔴 dossier ouvert : refus avec le message, fiche non classée", async () => {
    refus.mockResolvedValue("Un contrat est déjà ouvert pour cette personne : fermez-le.");
    const r = await classerSansSuiteAction(ID);
    expect(r).toMatchObject({
      ok: false,
      message: expect.stringMatching(/contrat est déjà ouvert/),
    });
    expect(appliquer).not.toHaveBeenCalled();
  });

  it("lecture en panne : pas de classement", async () => {
    refus.mockRejectedValue(new Error("db"));
    const r = await classerSansSuiteAction(ID);
    expect(r.ok).toBe(false);
    expect(appliquer).not.toHaveBeenCalled();
  });

  it("aucun dossier ouvert : la fiche est classée", async () => {
    const r = await classerSansSuiteAction(ID);
    expect(r.ok).toBe(true);
    expect(appliquer).toHaveBeenCalledWith(ID, "sans-suite", "adm_1");
  });
});
