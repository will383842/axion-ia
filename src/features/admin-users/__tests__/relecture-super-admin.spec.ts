/** `requireSuperAdmin` relit rôle et statut en base au moment d'écrire. */

import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  session: { user: { id: "u1", role: "super_admin" } } as unknown,
  prisma: { adminUser: { findUnique: vi.fn(), count: vi.fn(), findMany: vi.fn() } },
}));

vi.mock("@/lib/prisma", () => ({ prisma: h.prisma }));
vi.mock("@/auth", () => ({ auth: vi.fn(async () => h.session) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/client-ip", () => ({ getClientIp: vi.fn(async () => "203.0.113.1") }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: vi.fn(async () => ({ allowed: true })) }));

beforeEach(() => {
  vi.clearAllMocks();
  h.session = { user: { id: "u1", role: "super_admin" } };
});

const REFUS = { ok: false, error: "Action réservée au super-admin." };

async function appel() {
  const { createAdminUserAction } = await import("../actions");
  return createAdminUserAction({ ok: false, error: "" }, new FormData());
}

describe("requireSuperAdmin", () => {
  it("refuse un compte rétrogradé en base", async () => {
    h.prisma.adminUser.findUnique.mockResolvedValue({ role: "admin", status: "active" });
    expect(await appel()).toEqual(REFUS);
  });

  it("refuse un compte suspendu en base", async () => {
    h.prisma.adminUser.findUnique.mockResolvedValue({ role: "super_admin", status: "suspended" });
    expect(await appel()).toEqual(REFUS);
  });

  it("refuse un compte absent de la base", async () => {
    h.prisma.adminUser.findUnique.mockResolvedValue(null);
    expect(await appel()).toEqual(REFUS);
  });

  it("laisse passer un super_admin actif", async () => {
    h.prisma.adminUser.findUnique.mockResolvedValue({ role: "super_admin", status: "active" });
    expect(await appel()).not.toEqual(REFUS);
  });
});
