/**
 * Chaque action sensible sur un compte d'administrateur exige l'identité de la
 * personne qui agit : son mot de passe, plus un code si sa double
 * authentification est active. Sans cela, rien n'est écrit en base.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { current2FACode } from "@/lib/auth-2fa";
import {
  MSG_CODE_REFUSE,
  MSG_MOT_DE_PASSE_ACTUEL_INCORRECT,
} from "@/features/admin-auth/messages-identite";

const h = vi.hoisted(() => {
  const tx = {
    $queryRaw: vi.fn(async () => []),
    adminUser: {
      findUnique: vi.fn(),
      create: vi.fn(async () => ({ id: "nouveau" })),
      update: vi.fn(async () => ({})),
      updateMany: vi.fn(async () => ({ count: 1 })),
      count: vi.fn(async () => 2),
    },
    activityLog: { create: vi.fn(async () => ({})) },
  };
  return {
    SESSION_ID: "11111111-1111-4111-8111-111111111111",
    tx,
    deuxFacteurs: false,
    cible: { role: "editor", status: "active" },
    limite: vi.fn(),
    hash: vi.fn(async () => "empreinte"),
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
  hashPassword: h.hash,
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
const BON = { password: "le bon mot de passe" };
const NOUVEAU = "le mot de passe du nouveau compte";

beforeEach(() => {
  vi.clearAllMocks();
  h.deuxFacteurs = false;
  h.cible = { role: "editor", status: "active" };
  h.limite.mockResolvedValue({ allowed: true, panne: false });
  h.prisma.adminUser.findUnique.mockImplementation(async (args: { where: { id: string } }) => ({
    ...(args.where.id === CIBLE_ID ? h.cible : { role: "super_admin", status: "active" }),
    passwordHash: "x",
    twoFactorEnabled: h.deuxFacteurs,
    twoFactorSecret: h.deuxFacteurs ? SECRET : null,
  }));
  h.tx.adminUser.findUnique.mockImplementation(async (args: { where: { id: string } }) =>
    args.where.id === CIBLE_ID ? h.cible : { role: "super_admin", status: "active" },
  );
});

function formulaire(champs: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(champs)) f.set(k, v);
  return f;
}
const init = { ok: false, error: "" } as const;
type Champs = Record<string, string>;

const creer = async (champs: Champs) => {
  const { createAdminUserAction } = await import("../actions");
  return createAdminUserAction(
    init,
    formulaire({
      name: "Nom Test",
      email: "a@example.test",
      newPassword: NOUVEAU,
      role: "admin",
      ...champs,
    }),
  );
};
const modifier = async (champs: Champs) => {
  const { updateAdminUserAction } = await import("../actions");
  return updateAdminUserAction(init, formulaire({ id: CIBLE_ID, ...champs }));
};

const ACTIONS: Record<string, (champs: Champs) => Promise<{ ok: boolean }>> = {
  création: creer,
  rôle: (c) => modifier({ role: "admin", status: "active", ...c }),
  suspension: (c) => modifier({ role: "editor", status: "suspended", ...c }),
  réactivation: (c) => {
    h.cible = { role: "editor", status: "suspended" };
    return modifier({ role: "editor", status: "active", ...c });
  },
  "mot de passe d'autrui": async (c) => {
    const { resetPasswordCrossUserAction } = await import("../actions");
    return resetPasswordCrossUserAction(
      init,
      formulaire({ id: CIBLE_ID, newPassword: NOUVEAU, ...c }),
    );
  },
  "double authentification d'autrui": async (c) => {
    const { reset2FACrossUserAction } = await import("../actions");
    return reset2FACrossUserAction(init, formulaire({ id: CIBLE_ID, ...c }));
  },
};

function aucuneEcriture() {
  expect(h.tx.adminUser.create).not.toHaveBeenCalled();
  expect(h.tx.adminUser.update).not.toHaveBeenCalled();
  expect(h.tx.adminUser.updateMany).not.toHaveBeenCalled();
  expect(h.tx.activityLog.create).not.toHaveBeenCalled();
}
const ecritures = () =>
  h.tx.adminUser.create.mock.calls.length +
  h.tx.adminUser.update.mock.calls.length +
  h.tx.adminUser.updateMany.mock.calls.length;

describe.each(Object.entries(ACTIONS))("%s", (_nom, appel) => {
  it.each([{}, { password: "un autre mot de passe" }])(
    "refus sans le bon mot de passe, rien d'écrit (%o)",
    async (champs) => {
      expect(await appel(champs)).toEqual({ ok: false, error: MSG_MOT_DE_PASSE_ACTUEL_INCORRECT });
      aucuneEcriture();
    },
  );

  it("refus sans code quand la double authentification de l'appelant est active", async () => {
    h.deuxFacteurs = true;
    expect(await appel(BON)).toEqual({ ok: false, error: MSG_CODE_REFUSE });
    aucuneEcriture();
  });

  it("réussite avec le seul mot de passe sans double authentification", async () => {
    expect((await appel(BON)).ok).toBe(true);
    expect(ecritures()).toBe(1);
  });

  it("réussite avec le mot de passe et le code", async () => {
    h.deuxFacteurs = true;
    expect((await appel({ ...BON, code: current2FACode(SECRET) })).ok).toBe(true);
    expect(ecritures()).toBe(1);
  });
});

describe("création : les deux mots de passe ne se confondent pas", () => {
  it("le mot de passe du nouveau compte n'est jamais pris pour celui de l'appelant", async () => {
    expect(await creer({ newPassword: BON.password })).toEqual({
      ok: false,
      error: MSG_MOT_DE_PASSE_ACTUEL_INCORRECT,
    });
    expect(h.hash).not.toHaveBeenCalled();
    aucuneEcriture();
  });

  it("l'empreinte enregistrée est celle du nouveau mot de passe", async () => {
    expect((await creer(BON)).ok).toBe(true);
    expect(h.hash).toHaveBeenCalledTimes(1);
    expect(h.hash).toHaveBeenCalledWith(NOUVEAU);
  });
});

describe("statut inchangé", () => {
  it("ni écriture du statut, ni demande d'identité", async () => {
    expect(await modifier({ role: "editor", status: "active", name: "Autre" })).toEqual({
      ok: true,
    });
    expect(h.tx.adminUser.update).toHaveBeenCalledWith({
      where: { id: CIBLE_ID },
      data: { name: "Autre" },
    });
    expect(h.limite).not.toHaveBeenCalled();
  });
});

describe("réinitialisation de la double authentification : quota horaire", () => {
  const quota = () =>
    h.limite.mock.calls.filter(([cle]) => String(cle).startsWith("auth:reset2fa:"));

  it("un mauvais mot de passe ne consomme pas le quota", async () => {
    await ACTIONS["double authentification d'autrui"]!({ password: "faute de frappe" });
    expect(quota()).toHaveLength(0);
    await ACTIONS["double authentification d'autrui"]!(BON);
    expect(quota()).toHaveLength(1);
  });
});
