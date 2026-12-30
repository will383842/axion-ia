/**
 * Préparation et confirmation de la 2FA : l'état du compte est relu au moment
 * d'écrire (compte actif, 2FA non déjà activée).
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { current2FACode, generate2FASecret } from "@/lib/auth-2fa";
import { chiffrerSecret2FA } from "@/lib/auth-2fa-secret";

const ID = "admin-1";

const h = vi.hoisted(() => ({
  prisma: {
    adminUser: { findUnique: vi.fn(), updateMany: vi.fn() },
    adminCodeSecours: { updateMany: vi.fn(), createMany: vi.fn() },
    activityLog: { create: vi.fn() },
    $transaction: vi.fn(),
  },
  vus: new Set<string>(),
}));

vi.mock("@/lib/prisma", () => ({ prisma: h.prisma }));
vi.mock("@/auth", () => ({
  auth: vi.fn(async () => ({ user: { id: "admin-1" } })),
  authActivation: vi.fn(async () => ({ user: { id: "admin-1" } })),
  unstable_update: vi.fn(),
  signIn: vi.fn(),
  signOut: vi.fn(),
}));
vi.mock("@/lib/auth-password", () => ({ verifyPasswordSafe: vi.fn(async () => true) }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => ({ allowed: true, panne: false })),
  consulterRateLimit: vi.fn(),
  enregistrerTentative: vi.fn(),
}));
vi.mock("@/lib/client-ip", () => ({ getClientIp: vi.fn(async () => "203.0.113.1") }));
vi.mock("@/lib/redis", () => {
  return {
    redis: {
      set: vi.fn(async (cle: string) => (h.vus.has(cle) ? null : (h.vus.add(cle), "OK"))),
    },
  };
});
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

beforeEach(() => {
  process.env["PII_ENCRYPTION_KEY"] = "a".repeat(64);
  vi.clearAllMocks();
  h.vus.clear();
  h.prisma.adminUser.updateMany.mockResolvedValue({ count: 1 });
  h.prisma.activityLog.create.mockResolvedValue({});
  h.prisma.adminCodeSecours.updateMany.mockResolvedValue({ count: 1 });
  h.prisma.adminCodeSecours.createMany.mockResolvedValue({ count: 10 });
  h.prisma.$transaction.mockImplementation(async (arg: unknown) =>
    (arg as (tx: unknown) => unknown)(h.prisma),
  );
});

describe("préparation", () => {
  it("refuse un compte non actif, sans écrire", async () => {
    h.prisma.adminUser.findUnique.mockResolvedValue({
      email: "a@example.com",
      status: "suspended",
      twoFactorEnabled: false,
      twoFactorSecret: null,
    });
    const { setup2FAStartAction } = await import("../actions");
    const res = await setup2FAStartAction();
    expect(res).toEqual({ ok: false, error: "Utilisateur introuvable." });
    expect(h.prisma.adminUser.updateMany).not.toHaveBeenCalled();
  });

  it("l'écriture est conditionnée au statut actif", async () => {
    h.prisma.adminUser.findUnique
      .mockResolvedValueOnce({
        email: "a@example.com",
        status: "active",
        twoFactorEnabled: false,
        twoFactorSecret: null,
      })
      .mockResolvedValueOnce({ twoFactorSecret: null, twoFactorEnabled: false });
    const { setup2FAStartAction } = await import("../actions");
    await setup2FAStartAction();
    const arg = h.prisma.adminUser.updateMany.mock.calls[0]?.[0] as { where: { status?: string } };
    expect(arg.where.status).toBe("active");
  });

  it("refuse si la relecture montre la 2FA déjà activée", async () => {
    h.prisma.adminUser.findUnique
      .mockResolvedValueOnce({
        email: "a@example.com",
        status: "active",
        twoFactorEnabled: false,
        twoFactorSecret: null,
      })
      .mockResolvedValueOnce({
        twoFactorSecret: chiffrerSecret2FA(ID, generate2FASecret("a@example.com").secret),
        twoFactorEnabled: true,
      });
    const { setup2FAStartAction } = await import("../actions");
    const res = await setup2FAStartAction();
    expect(res).toEqual({ ok: false, error: "2FA déjà activée." });
  });
});

describe("confirmation", () => {
  it("refuse un compte non actif, sans écrire", async () => {
    const { secret } = generate2FASecret("a@example.com");
    h.prisma.adminUser.findUnique.mockResolvedValue({
      status: "suspended",
      twoFactorEnabled: false,
      twoFactorSecret: chiffrerSecret2FA(ID, secret),
    });
    const f = new FormData();
    f.set("code", current2FACode(secret));
    const { setup2FAConfirmAction } = await import("../actions");
    const res = await setup2FAConfirmAction({ ok: false, error: "" }, f);
    expect(res).toEqual({ ok: false, error: "Utilisateur introuvable." });
    expect(h.prisma.adminUser.updateMany).not.toHaveBeenCalled();
  });

  it("l'écriture est conditionnée au statut actif", async () => {
    const { secret } = generate2FASecret("a@example.com");
    h.prisma.adminUser.findUnique.mockResolvedValue({
      status: "active",
      twoFactorEnabled: false,
      twoFactorSecret: chiffrerSecret2FA(ID, secret),
    });
    const f = new FormData();
    f.set("code", current2FACode(secret));
    const { setup2FAConfirmAction } = await import("../actions");
    await setup2FAConfirmAction({ ok: false, error: "" }, f);
    const arg = h.prisma.adminUser.updateMany.mock.calls[0]?.[0] as { where: { status?: string } };
    expect(arg.where.status).toBe("active");
  });
});

describe("confirmation à zéro ligne écrite", () => {
  it("rend le message de rechargement", async () => {
    const { secret } = generate2FASecret("a@example.com");
    h.prisma.adminUser.findUnique.mockResolvedValue({
      status: "active",
      twoFactorEnabled: false,
      twoFactorSecret: chiffrerSecret2FA(ID, secret),
    });
    h.prisma.adminUser.updateMany.mockResolvedValue({ count: 0 });
    const f = new FormData();
    f.set("code", current2FACode(secret));
    const { setup2FAConfirmAction } = await import("../actions");
    const res = await setup2FAConfirmAction({ ok: false, error: "" }, f);
    expect(res).toEqual({ ok: false, error: "État du compte modifié, rechargez la page." });
    expect(h.prisma.activityLog.create).not.toHaveBeenCalled();
  });
});

describe("changement de téléphone", () => {
  async function appel(secretChiffre: string | null, extra: object = {}) {
    h.prisma.adminUser.findUnique.mockResolvedValue({
      passwordHash: "x",
      role: "admin",
      status: "active",
      twoFactorEnabled: true,
      twoFactorSecret: secretChiffre,
      ...extra,
    });
    const f = new FormData();
    f.set("password", "mot de passe essai");
    f.set("code", current2FACode(SECRET));
    const { changerTelephone2FAAction } = await import("../actions");
    return changerTelephone2FAAction({ ok: false, error: "" }, f);
  }
  const SECRET = generate2FASecret("a@example.com").secret;

  it("l'écriture est conditionnée au compte actif, à la 2FA active et au secret lu", async () => {
    const chiffre = chiffrerSecret2FA(ID, SECRET);
    // `redirect` est simulé : l'action va au bout et ne rend rien.
    expect(await appel(chiffre)).toBeUndefined();
    const arg = h.prisma.adminUser.updateMany.mock.calls[0]?.[0] as { where: object };
    expect(arg.where).toEqual({
      id: ID,
      status: "active",
      twoFactorEnabled: true,
      twoFactorSecret: chiffre,
    });
  });

  it("zéro ligne écrite : refus, rien de journalisé", async () => {
    h.prisma.adminUser.updateMany.mockResolvedValue({ count: 0 });
    const res = await appel(chiffrerSecret2FA(ID, SECRET));
    expect(res).toEqual({ ok: false, error: "État du compte modifié, rechargez la page." });
    expect(h.prisma.activityLog.create).not.toHaveBeenCalled();
  });

  it("compte non actif : refus, sans écrire", async () => {
    const res = await appel(chiffrerSecret2FA(ID, SECRET), { status: "suspended" });
    expect(res.ok).toBe(false);
    expect(h.prisma.adminUser.updateMany).not.toHaveBeenCalled();
  });
});
