// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const { auth, upsert, journal } = vi.hoisted(() => ({
  auth: vi.fn(),
  upsert: vi.fn(),
  journal: vi.fn(),
}));
vi.mock("@/auth", () => ({ auth }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "127.0.0.1" }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    setting: { findUnique: async () => null, upsert },
    activityLog: { create: journal },
    $transaction: (l: unknown[]) => Promise.all(l),
  },
}));

import { changerOuvertureAutoAction } from "../ouverture-auto";

beforeEach(() => vi.clearAllMocks());

describe("changerOuvertureAutoAction", () => {
  it.each([null, "editor", "reader", "secretaire", "responsable_qualite"])(
    "refuse le rôle %s sans rien écrire",
    async (role) => {
      auth.mockResolvedValue(role ? { user: { id: "u", role } } : null);
      expect((await changerOuvertureAutoAction("arret")).ok).toBe(false);
      expect(upsert).not.toHaveBeenCalled();
      expect(journal).not.toHaveBeenCalled();
    },
  );

  it.each(["super_admin", "admin"])(
    "%s : écrit le seul réglage du mode et le journal",
    async (role) => {
      auth.mockResolvedValue({ user: { id: "u", role } });
      expect((await changerOuvertureAutoAction("arret")).ok).toBe(true);
      expect(upsert).toHaveBeenCalledTimes(1);
      expect(upsert.mock.calls[0]![0]).toMatchObject({
        where: { key: "cas_concrets.ouverture_auto" },
        update: { value: { mode: "arret" } },
      });
      expect(journal).toHaveBeenCalledTimes(1);
    },
  );

  it("refuse un mode inconnu", async () => {
    auth.mockResolvedValue({ user: { id: "u", role: "admin" } });
    expect((await changerOuvertureAutoAction("tout")).ok).toBe(false);
    expect(upsert).not.toHaveBeenCalled();
  });
});
