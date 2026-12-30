/**
 * « Changer de téléphone » et « Régénérer mes codes » : un code TOTP déjà
 * accepté ne sert pas une seconde fois ; la régénération relit l'état du
 * compte dans la transaction.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
vi.mock("@/lib/redis", () => ({
  redis: {
    set: vi.fn(async (cle: string) => (h.vus.has(cle) ? null : (h.vus.add(cle), "OK"))),
  },
}));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

let secret: string;

function formulaire(): FormData {
  const f = new FormData();
  f.set("password", "mot de passe essai");
  f.set("code", current2FACode(secret));
  return f;
}

beforeEach(() => {
  vi.stubEnv("AUTH_SECRET", "secret de test pour les codes de secours 0123456789");
  process.env["PII_ENCRYPTION_KEY"] = "a".repeat(64);
  vi.clearAllMocks();
  h.vus.clear();
  secret = generate2FASecret("a@example.com").secret;
  h.prisma.adminUser.findUnique.mockResolvedValue({
    passwordHash: "x",
    status: "active",
    twoFactorEnabled: true,
    twoFactorSecret: chiffrerSecret2FA(ID, secret),
  });
  h.prisma.adminUser.updateMany.mockResolvedValue({ count: 1 });
  h.prisma.activityLog.create.mockResolvedValue({});
  h.prisma.adminCodeSecours.updateMany.mockResolvedValue({ count: 1 });
  h.prisma.adminCodeSecours.createMany.mockResolvedValue({ count: 10 });
  h.prisma.$transaction.mockImplementation(async (arg: unknown) =>
    (arg as (tx: unknown) => unknown)(h.prisma),
  );
});

describe("anti-rejeu du code TOTP", () => {
  // Milieu d'une fenêtre TOTP de 30 s : les deux appels à `formulaire()` rendent
  // le même code, quelle que soit l'heure réelle. Seule `Date` est figée : les
  // minuteurs restent réels, pour ne pas bloquer les actions asynchrones.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-01-01T00:00:15.000Z") });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("régénérer : le même code TOTP ne sert pas deux fois", async () => {
    const { regenererCodesSecoursAction } = await import("../actions");
    const etat = { ok: false as const, error: "" };
    const premier = await regenererCodesSecoursAction(etat, formulaire());
    expect(premier.ok).toBe(true);
    const second = await regenererCodesSecoursAction(etat, formulaire());
    expect(second).toEqual({ ok: false, error: "Code incorrect ou déjà utilisé." });
  });

  it("changer de téléphone : un code déjà accepté est refusé, sans écrire", async () => {
    const { regenererCodesSecoursAction, changerTelephone2FAAction } = await import("../actions");
    const etat = { ok: false as const, error: "" };
    await regenererCodesSecoursAction(etat, formulaire());
    h.prisma.adminUser.updateMany.mockClear();
    const res = await changerTelephone2FAAction(etat, formulaire());
    expect(res).toEqual({ ok: false, error: "Code incorrect ou déjà utilisé." });
    expect(h.prisma.adminUser.updateMany).not.toHaveBeenCalled();
  });
});

describe("régénération : état relu dans la transaction", () => {
  it("2FA éteinte entre-temps : aucun code neuf écrit", async () => {
    h.prisma.adminUser.updateMany.mockResolvedValue({ count: 0 });
    const { regenererCodesSecoursAction } = await import("../actions");
    const res = await regenererCodesSecoursAction({ ok: false, error: "" }, formulaire());
    expect(res.ok).toBe(false);
    expect(h.prisma.adminCodeSecours.createMany).not.toHaveBeenCalled();
  });
});
