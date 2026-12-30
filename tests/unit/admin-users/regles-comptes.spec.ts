import { beforeEach, describe, expect, it, vi } from "vitest";

type Compte = { id: string; role: string; status: string; name: string };

const { etat, tx } = vi.hoisted(() => {
  const etat = {
    comptes: [] as Compte[],
    session: null as { user: { id: string; role: string } } | null,
  };
  const tx = {
    $queryRaw: vi.fn(async () => []),
    adminUser: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        const c = etat.comptes.find((x) => x.id === where.id);
        return c ? { role: c.role, status: c.status } : null;
      }),
      count: vi.fn(
        async () =>
          etat.comptes.filter((c) => c.role === "super_admin" && c.status === "active").length,
      ),
      update: vi.fn(async ({ where, data }: { where: { id: string }; data: Partial<Compte> }) => {
        Object.assign(
          etat.comptes.find((x) => x.id === where.id)!,
          data,
        );
      }),
    },
    activityLog: { create: vi.fn(async () => ({})) },
  };
  return { etat, tx };
});

vi.mock("@/auth", () => ({ auth: async () => etat.session }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    adminUser: tx.adminUser,
    activityLog: tx.activityLog,
    $transaction: async (arg: unknown) =>
      typeof arg === "function" ? (arg as (t: typeof tx) => unknown)(tx) : Promise.all(arg as []),
  },
}));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "127.0.0.1" }));
vi.mock("@/lib/auth-password", () => ({ hashPassword: async () => "x" }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ allowed: true }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

// La confirmation d'identité a ses propres essais (compte-propre.spec.ts).
vi.mock("@/features/admin-auth/verifier-identite", () => ({
  refusIdentiteAppelant: async () => null,
}));

import { updateAdminUserAction } from "@/features/admin-users/actions";

const U1 = "11111111-1111-4111-8111-111111111111";
const U2 = "22222222-2222-4222-8222-222222222222";
const U3 = "33333333-3333-4333-8333-333333333333";

function formulaire(champs: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(champs)) f.set(k, v);
  return f;
}
const init = { ok: false, error: "" } as const;

beforeEach(() => {
  vi.clearAllMocks();
  etat.comptes = [
    { id: U1, role: "super_admin", status: "active", name: "Premier" },
    { id: U2, role: "admin", status: "active", name: "Second" },
    { id: U3, role: "editor", status: "active", name: "Troisième" },
  ];
  etat.session = { user: { id: U2, role: "admin" } };
});

describe("updateAdminUserAction — règles de gestion", () => {
  it("un admin ne modifie pas un super-admin, nom compris", async () => {
    const r = await updateAdminUserAction(init, formulaire({ id: U1, name: "Autre nom" }));
    expect(r.ok).toBe(false);
    expect(etat.comptes[0]!.name).toBe("Premier");
  });

  it("un admin ne suspend pas un super-admin", async () => {
    const r = await updateAdminUserAction(init, formulaire({ id: U1, status: "suspended" }));
    expect(r.ok).toBe(false);
    expect(etat.comptes[0]!.status).toBe("active");
  });

  it("le seul super-admin ne peut pas se rétrograder lui-même", async () => {
    etat.session = { user: { id: U1, role: "super_admin" } };
    const r = await updateAdminUserAction(init, formulaire({ id: U1, role: "admin" }));
    expect(r.ok).toBe(false);
    expect(etat.comptes[0]!.role).toBe("super_admin");
    expect(tx.activityLog.create).not.toHaveBeenCalled();
  });

  it("appelant suspendu en base : refus, même avec une session qui annonce un super-admin", async () => {
    etat.session = { user: { id: U3, role: "super_admin" } };
    etat.comptes[2]!.role = "super_admin";
    etat.comptes[2]!.status = "suspended";
    const r = await updateAdminUserAction(init, formulaire({ id: U2, name: "Nom changé" }));
    expect(r.ok).toBe(false);
    expect(etat.comptes[1]!.name).toBe("Second");
    expect(tx.activityLog.create).not.toHaveBeenCalled();
  });

  it("appelant rétrogradé en base : refus du changement de rôle", async () => {
    etat.session = { user: { id: U1, role: "super_admin" } };
    etat.comptes[0]!.role = "admin";
    etat.comptes[1]!.role = "super_admin";
    const r = await updateAdminUserAction(init, formulaire({ id: U3, role: "admin" }));
    expect(r.ok).toBe(false);
    expect(etat.comptes[2]!.role).toBe("editor");
    expect(tx.activityLog.create).not.toHaveBeenCalled();
  });

  it("appelant rétrogradé en simple éditeur en base : refus", async () => {
    etat.session = { user: { id: U1, role: "admin" } };
    etat.comptes[0]!.role = "editor";
    const r = await updateAdminUserAction(init, formulaire({ id: U3, status: "suspended" }));
    expect(r.ok).toBe(false);
    expect(etat.comptes[2]!.status).toBe("active");
    expect(tx.activityLog.create).not.toHaveBeenCalled();
  });

  it("appelant absent de la base : refus", async () => {
    etat.session = { user: { id: U3, role: "super_admin" } };
    etat.comptes.splice(2, 1);
    const r = await updateAdminUserAction(init, formulaire({ id: U2, name: "Nom changé" }));
    expect(r.ok).toBe(false);
    expect(tx.activityLog.create).not.toHaveBeenCalled();
  });

  it("compte visé introuvable : refus, sans journal", async () => {
    etat.session = { user: { id: U1, role: "super_admin" } };
    const r = await updateAdminUserAction(
      init,
      formulaire({ id: "99999999-9999-4999-8999-999999999999", name: "Nom changé" }),
    );
    expect(r).toEqual({ ok: false, error: "Compte introuvable." });
    expect(tx.activityLog.create).not.toHaveBeenCalled();
  });

  it("super-admin suspendu : un admin ne le modifie pas", async () => {
    etat.comptes[0]!.status = "suspended";
    const r = await updateAdminUserAction(init, formulaire({ id: U1, status: "active" }));
    expect(r.ok).toBe(false);
    expect(etat.comptes[0]!.status).toBe("suspended");
    expect(tx.activityLog.create).not.toHaveBeenCalled();
  });

  it("l'appelant est verrouillé dans la transaction, avec les super-admins actifs", async () => {
    etat.session = { user: { id: U1, role: "super_admin" } };
    await updateAdminUserAction(init, formulaire({ id: U3, name: "Nouveau" }));
    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    const appel = tx.$queryRaw.mock.calls[0] as unknown as [string[], ...unknown[]];
    expect(appel[0].join("?")).toMatch(/FOR UPDATE/);
    expect(appel.slice(1)).toContain(U1);
  });

  it("autorisé : un super-admin rétrograde un autre super-admin s'il en reste un", async () => {
    etat.session = { user: { id: U3, role: "super_admin" } };
    etat.comptes[2]!.role = "super_admin";
    const r = await updateAdminUserAction(init, formulaire({ id: U1, role: "admin" }));
    expect(r.ok).toBe(true);
    expect(etat.comptes[0]!.role).toBe("admin");
    expect(tx.activityLog.create).toHaveBeenCalledTimes(1);
  });

  it("autorisé : un admin suspend un éditeur", async () => {
    const r = await updateAdminUserAction(init, formulaire({ id: U3, status: "suspended" }));
    expect(r.ok).toBe(true);
    expect(etat.comptes[2]!.status).toBe("suspended");
  });

  it("autorisé : le seul super-admin peut changer son propre nom", async () => {
    etat.session = { user: { id: U1, role: "super_admin" } };
    const r = await updateAdminUserAction(init, formulaire({ id: U1, name: "Nouveau nom" }));
    expect(r.ok).toBe(true);
    expect(etat.comptes[0]!.name).toBe("Nouveau nom");
  });
});
