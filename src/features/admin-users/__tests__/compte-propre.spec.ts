/**
 * Agir sur son propre compte (mot de passe, double authentification) exige le
 * mot de passe actuel, plus un code si la double authentification est active.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { current2FACode } from "@/lib/auth-2fa";

const h = vi.hoisted(() => {
  const tx = {
    $queryRaw: vi.fn(async () => []),
    adminUser: {
      findUnique: vi.fn(),
      updateMany: vi.fn(async () => ({ count: 1 })),
    },
    activityLog: { create: vi.fn(async () => ({})) },
  };
  return {
    SESSION_ID: "11111111-1111-4111-8111-111111111111",
    tx,
    deuxFacteurs: false,
    limite: vi.fn(),
    prisma: {
      adminUser: { findUnique: vi.fn() },
      adminCodeSecours: { updateMany: vi.fn(async () => ({ count: 0 })) },
      $transaction: vi.fn(async (fn: (t: unknown) => unknown) => fn(tx)),
    },
  };
});

vi.mock("@/lib/prisma", () => ({ prisma: h.prisma }));
vi.mock("@/auth", () => ({
  auth: vi.fn(async () => ({
    user: { id: h.SESSION_ID, role: "super_admin", versionSession: 3 },
  })),
  unstable_update: vi.fn(),
}));
vi.mock("@/lib/auth-reconduite", () => ({ demanderReconduite: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/client-ip", () => ({ getClientIp: vi.fn(async () => "203.0.113.1") }));
vi.mock("@/lib/auth-password", () => ({
  hashPassword: vi.fn(async () => "empreinte"),
  verifyPasswordSafe: vi.fn(async (_h: unknown, mdp: string) => mdp === "le bon mot de passe"),
}));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: h.limite }));
vi.mock("@/lib/auth-2fa-secret", () => ({
  verifierCode2FAStocke: (_id: string, code: string, secret: string) => ({
    valide: code === current2FACode(secret),
  }),
}));
vi.mock("@/lib/auth-anti-rejeu-totp", () => ({ reserverCodeTotp: vi.fn(async () => true) }));

const SECRET = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP";
const CIBLE_ID = "00000000-0000-4000-8000-000000000002";

beforeEach(() => {
  vi.clearAllMocks();
  h.deuxFacteurs = false;
  h.limite.mockResolvedValue({ allowed: true, panne: false });
  h.prisma.adminUser.findUnique.mockImplementation(async () => ({
    role: "super_admin",
    status: "active",
    passwordHash: "x",
    twoFactorEnabled: h.deuxFacteurs,
    twoFactorSecret: h.deuxFacteurs ? SECRET : null,
  }));
  h.tx.adminUser.findUnique.mockResolvedValue({ role: "super_admin", status: "active" });
});

function formulaire(champs: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(champs)) f.set(k, v);
  return f;
}

const ACTIONS = {
  "mot de passe": async (id: string, champs: Record<string, string>) => {
    const { resetPasswordCrossUserAction } = await import("../actions");
    return resetPasswordCrossUserAction(
      { ok: false, error: "" },
      formulaire({ id, newPassword: "un nouveau mot de passe", ...champs }),
    );
  },
  "double authentification": async (id: string, champs: Record<string, string>) => {
    const { reset2FACrossUserAction } = await import("../actions");
    return reset2FACrossUserAction({ ok: false, error: "" }, formulaire({ id, ...champs }));
  },
};

describe.each(Object.entries(ACTIONS))("son propre compte : %s", (_nom, appel) => {
  const bon = { password: "le bon mot de passe" };

  it.each([{}, { password: "un autre mot de passe" }])(
    "refuse sans écrire : %o",
    async (champs) => {
      expect(await appel(h.SESSION_ID, champs)).toEqual({
        ok: false,
        error: "Mot de passe actuel incorrect.",
      });
      expect(h.tx.adminUser.updateMany).not.toHaveBeenCalled();
    },
  );

  it("accepte avec le mot de passe actuel, écriture conditionnée à la version", async () => {
    expect(await appel(h.SESSION_ID, bon)).toEqual({ ok: true });
    expect(h.tx.adminUser.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: h.SESSION_ID, sessionVersion: 3 } }),
    );
  });

  it("2FA active : un code est exigé en plus", async () => {
    h.deuxFacteurs = true;
    expect(await appel(h.SESSION_ID, bon)).toEqual({
      ok: false,
      error: "Code incorrect ou déjà utilisé.",
    });
    expect(h.tx.adminUser.updateMany).not.toHaveBeenCalled();
    expect(await appel(h.SESSION_ID, { ...bon, code: current2FACode(SECRET) })).toEqual({
      ok: true,
    });
  });

  it("les essais sont limités, compteur muet compris", async () => {
    h.limite.mockImplementation(async (cle: string) => ({
      allowed: !cle.startsWith("auth:2fa-setup:"),
      panne: false,
    }));
    const res = await appel(h.SESSION_ID, bon);
    expect(!res.ok && res.error).toContain("Trop de tentatives");
    expect(h.tx.adminUser.updateMany).not.toHaveBeenCalled();
  });

  it("le compte d'une autre personne : inchangé", async () => {
    expect(await appel(CIBLE_ID, {})).toEqual({ ok: true });
    expect(h.tx.adminUser.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: CIBLE_ID } }),
    );
  });
});
