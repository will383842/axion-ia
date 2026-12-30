/**
 * Création, réinitialisation de la double authentification et du mot de passe :
 * rôle et statut de l'appelant relus sous verrou, dans la transaction d'écriture.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  const SESSION_ID = "11111111-1111-4111-8111-111111111111";
  const ordre: string[] = [];
  const tx = {
    $queryRaw: vi.fn(async () => {
      ordre.push("verrou");
      return [];
    }),
    adminUser: {
      findUnique: vi.fn(),
      create: vi.fn(async () => {
        ordre.push("ecriture");
        return { id: "nouveau" };
      }),
      updateMany: vi.fn(async () => {
        ordre.push("ecriture");
        return { count: 1 };
      }),
    },
    activityLog: { create: vi.fn(async () => ({})) },
  };
  return {
    SESSION_ID,
    ordre,
    tx,
    session: { user: { id: SESSION_ID, role: "super_admin" } } as unknown,
    prisma: {
      adminUser: { findUnique: vi.fn(), count: vi.fn(), findMany: vi.fn() },
      $transaction: vi.fn(async (fn: (t: unknown) => unknown) => fn(tx)),
    },
  };
});

vi.mock("@/lib/prisma", () => ({ prisma: h.prisma }));
vi.mock("@/auth", () => ({ auth: vi.fn(async () => h.session) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/client-ip", () => ({ getClientIp: vi.fn(async () => "203.0.113.1") }));
vi.mock("@/lib/auth-password", () => ({ hashPassword: vi.fn(async () => "empreinte") }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: vi.fn(async () => ({ allowed: true })) }));

// La confirmation d'identité a ses propres essais (compte-propre.spec.ts).
vi.mock("@/features/admin-auth/verifier-identite", () => ({
  refusIdentiteAppelant: async () => null,
}));

const { SESSION_ID } = h;
const CIBLE_ID = "00000000-0000-4000-8000-000000000002";

beforeEach(() => {
  vi.clearAllMocks();
  h.ordre.length = 0;
  h.session = { user: { id: SESSION_ID, role: "super_admin" } };
  h.prisma.adminUser.findUnique.mockResolvedValue({ role: "super_admin", status: "active" });
  h.tx.adminUser.findUnique.mockResolvedValue({ role: "super_admin", status: "active" });
  h.tx.adminUser.updateMany.mockImplementation(async () => {
    h.ordre.push("ecriture");
    return { count: 1 };
  });
});

const REFUS = { ok: false, error: "Action réservée au super-admin." };

function formulaire(champs: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(champs)) f.set(k, v);
  return f;
}

const ACTIONS = {
  création: async () => {
    const { createAdminUserAction } = await import("../actions");
    return createAdminUserAction(
      { ok: false, error: "" },
      formulaire({
        name: "Nom Test",
        email: "a@example.test",
        newPassword: "mot de passe essai",
        role: "admin",
      }),
    );
  },
  "réinitialisation de la double authentification": async () => {
    const { reset2FACrossUserAction } = await import("../actions");
    return reset2FACrossUserAction({ ok: false, error: "" }, formulaire({ id: CIBLE_ID }));
  },
  "réinitialisation du mot de passe": async () => {
    const { resetPasswordCrossUserAction } = await import("../actions");
    return resetPasswordCrossUserAction(
      { ok: false, error: "" },
      formulaire({ id: CIBLE_ID, newPassword: "mot de passe essai" }),
    );
  },
};

describe("requireSuperAdmin", () => {
  it("refuse un compte rétrogradé en base", async () => {
    h.prisma.adminUser.findUnique.mockResolvedValue({ role: "admin", status: "active" });
    expect(await ACTIONS["création"]()).toEqual(REFUS);
  });

  it("refuse un compte suspendu en base", async () => {
    h.prisma.adminUser.findUnique.mockResolvedValue({ role: "super_admin", status: "suspended" });
    expect(await ACTIONS["création"]()).toEqual(REFUS);
  });

  it("refuse un compte absent de la base", async () => {
    h.prisma.adminUser.findUnique.mockResolvedValue(null);
    expect(await ACTIONS["création"]()).toEqual(REFUS);
  });
});

describe.each(Object.entries(ACTIONS))("%s", (_nom, appel) => {
  it("relit l'appelant sous verrou, avec l'identifiant de la session, avant d'écrire", async () => {
    const res = await appel();
    expect(res.ok).toBe(true);
    expect(h.tx.adminUser.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: SESSION_ID } }),
    );
    expect(h.ordre).toEqual(["verrou", "ecriture"]);
  });

  it("refuse, sans écrire, si le rôle relu sous verrou n'est plus super_admin", async () => {
    h.tx.adminUser.findUnique.mockResolvedValue({ role: "admin", status: "active" });
    expect(await appel()).toEqual(REFUS);
    expect(h.tx.adminUser.create).not.toHaveBeenCalled();
    expect(h.tx.adminUser.updateMany).not.toHaveBeenCalled();
    expect(h.tx.activityLog.create).not.toHaveBeenCalled();
  });

  it("refuse, sans écrire, si le statut relu sous verrou est suspendu", async () => {
    h.tx.adminUser.findUnique.mockResolvedValue({ role: "super_admin", status: "suspended" });
    expect(await appel()).toEqual(REFUS);
    expect(h.tx.adminUser.create).not.toHaveBeenCalled();
    expect(h.tx.adminUser.updateMany).not.toHaveBeenCalled();
  });

  it("refuse, sans écrire, si l'appelant a disparu", async () => {
    h.tx.adminUser.findUnique.mockResolvedValue(null);
    expect(await appel()).toEqual(REFUS);
    expect(h.tx.activityLog.create).not.toHaveBeenCalled();
  });
});

describe("cible inexistante", () => {
  it.each(["réinitialisation de la double authentification", "réinitialisation du mot de passe"])(
    "%s : message clair, rien de journalisé",
    async (nom) => {
      h.tx.adminUser.updateMany.mockImplementationOnce(async () => ({ count: 0 }));
      expect(await ACTIONS[nom as keyof typeof ACTIONS]()).toEqual({
        ok: false,
        error: "Compte introuvable.",
      });
      expect(h.tx.activityLog.create).not.toHaveBeenCalled();
    },
  );
});
