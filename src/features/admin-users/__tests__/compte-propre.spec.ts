/**
 * Agir sur son propre compte (mot de passe, double authentification) exige le
 * mot de passe actuel, plus un code si la double authentification est active.
 * Même exigence pour le mot de passe, la double authentification ou le rôle du
 * compte d'un autre administrateur.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { current2FACode } from "@/lib/auth-2fa";

const h = vi.hoisted(() => {
  const tx = {
    $queryRaw: vi.fn(async () => []),
    adminUser: {
      findUnique: vi.fn(),
      updateMany: vi.fn(async () => ({ count: 1 })),
      update: vi.fn(async () => ({})),
      count: vi.fn(async () => 2),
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

describe.each(Object.entries(ACTIONS))("confirmation d'identité : %s", (_nom, appel) => {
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

  it.each([{}, { password: "un autre mot de passe" }])(
    "compte d'une autre personne sans le bon mot de passe : rien n'est écrit (%o)",
    async (champs) => {
      expect(await appel(CIBLE_ID, champs)).toEqual({
        ok: false,
        error: "Mot de passe actuel incorrect.",
      });
      expect(h.tx.adminUser.updateMany).not.toHaveBeenCalled();
    },
  );

  it("compte d'une autre personne : mot de passe de l'appelant, puis code si 2FA", async () => {
    h.deuxFacteurs = true;
    expect(await appel(CIBLE_ID, bon)).toEqual({
      ok: false,
      error: "Code incorrect ou déjà utilisé.",
    });
    expect(h.tx.adminUser.updateMany).not.toHaveBeenCalled();
    expect(await appel(CIBLE_ID, { ...bon, code: current2FACode(SECRET) })).toEqual({ ok: true });
    expect(h.tx.adminUser.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: CIBLE_ID } }),
    );
  });

  it("son compte changé entre-temps : session expirée, pas « compte introuvable »", async () => {
    h.tx.adminUser.updateMany.mockResolvedValueOnce({ count: 0 });
    expect(await appel(h.SESSION_ID, bon)).toEqual({
      ok: false,
      error: "Votre session a expiré, reconnectez-vous.",
    });
    expect(h.tx.activityLog.create).not.toHaveBeenCalled();
  });

  it("autre compte réellement absent : « Compte introuvable. »", async () => {
    h.tx.adminUser.updateMany.mockResolvedValueOnce({ count: 0 });
    expect(await appel(CIBLE_ID, bon)).toEqual({ ok: false, error: "Compte introuvable." });
  });
});

describe("changement de rôle", () => {
  const roleActuel = (role: string) =>
    h.prisma.adminUser.findUnique.mockImplementation(async (args: { where: { id: string } }) => ({
      role: args.where.id === CIBLE_ID ? role : "super_admin",
      status: "active",
      passwordHash: "x",
      twoFactorEnabled: false,
      twoFactorSecret: null,
    }));
  const maj = async (champs: Record<string, string>) => {
    const { updateAdminUserAction } = await import("../actions");
    return updateAdminUserAction({ ok: false, error: "" }, formulaire({ id: CIBLE_ID, ...champs }));
  };

  it("rôle différent sans le mot de passe de l'appelant : rien n'est écrit", async () => {
    roleActuel("editor");
    expect(await maj({ role: "admin" })).toEqual({
      ok: false,
      error: "Mot de passe actuel incorrect.",
    });
    expect(h.tx.adminUser.update).not.toHaveBeenCalled();
  });

  it("rôle différent avec le mot de passe : écrit", async () => {
    roleActuel("editor");
    expect(await maj({ role: "admin", password: "le bon mot de passe" })).toEqual({ ok: true });
    expect(h.tx.adminUser.update).toHaveBeenCalledWith({
      where: { id: CIBLE_ID },
      data: { role: "admin" },
    });
  });

  it("rôle inchangé : pas de mot de passe demandé, et le rôle n'est pas réécrit", async () => {
    roleActuel("editor");
    expect(await maj({ role: "editor", name: "Nouveau nom" })).toEqual({ ok: true });
    expect(h.tx.adminUser.update).toHaveBeenCalledWith({
      where: { id: CIBLE_ID },
      data: { name: "Nouveau nom" },
    });
    expect(h.limite).not.toHaveBeenCalled();
  });
});

// Voie « code de secours » : vraie consommation, sur une table simulée.
describe("code de secours à la place du code de l'application", () => {
  const BON = "ABCD-EFGH-IJKL-MNOP";

  beforeEach(async () => {
    vi.stubEnv("AUTH_SECRET", "secret-de-test-pour-les-codes-de-secours");
    h.deuxFacteurs = true;
    const { empreinteCodeSecours, normaliserCodeSecours } =
      await import("@/lib/auth-codes-secours");
    const vivants = new Set([empreinteCodeSecours(h.SESSION_ID, normaliserCodeSecours(BON))]);
    h.prisma.adminCodeSecours.updateMany.mockImplementation((async (args: {
      where: { codeHash?: string };
    }) => ({ count: vivants.delete(args.where.codeHash ?? "") ? 1 : 0 })) as never);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  const verifier = async (code: string) => {
    const { refusIdentiteAppelant } = await import("@/features/admin-auth/verifier-identite");
    return refusIdentiteAppelant(
      h.SESSION_ID,
      formulaire({ password: "le bon mot de passe", code }),
    );
  };

  it("accepte un bon code de secours", async () => {
    expect(await verifier(BON)).toBeNull();
  });

  it("refuse un mauvais code de secours", async () => {
    expect(await verifier("ZZZZ-ZZZZ-ZZZZ-ZZZZ")).toBe("Code incorrect ou déjà utilisé.");
  });

  it("un code de secours ne sert qu'une fois", async () => {
    expect(await verifier(BON)).toBeNull();
    expect(await verifier(BON)).toBe("Code incorrect ou déjà utilisé.");
  });
});
