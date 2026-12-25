/**
 * La copie de la console backlinks (`backlinks.*`) n'est ni listée, ni lisible, ni
 * modifiable, ni supprimable depuis la page Paramètres.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

const auth = vi.fn();
vi.mock("@/auth", () => ({ auth: () => auth() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => null }));
vi.mock("@/lib/admin-path", () => ({ adminPath: (_l: string, p: string) => `/fr/adm/${p}` }));

const findMany = vi.fn();
const findUnique = vi.fn();
const transaction = vi.fn(async (ops: unknown[]) => ops);
vi.mock("@/lib/prisma", () => ({
  prisma: {
    setting: {
      findMany: (a: unknown) => findMany(a),
      findUnique: (a: unknown) => findUnique(a),
      upsert: (a: unknown) => a,
      delete: (a: unknown) => a,
    },
    activityLog: { create: (a: unknown) => a },
    $transaction: (ops: unknown[]) => transaction(ops),
  },
}));

import {
  deleteSettingAction,
  getSettingAction,
  listSettingsAction,
  upsertSettingAction,
} from "../actions";

function fd(champs: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(champs)) f.set(k, v);
  return f;
}

beforeEach(() => {
  vi.clearAllMocks();
  auth.mockResolvedValue({ user: { id: "u-1", role: "super_admin" } });
});

describe("clés backlinks.*", () => {
  it("ne sont pas listées", async () => {
    findMany.mockResolvedValue([
      { key: "backlinks.vue" },
      { key: "Backlinks.autre" },
      { key: "maintenance.mode" },
    ]);
    expect(await listSettingsAction()).toEqual([{ key: "maintenance.mode" }]);
  });

  it("ne se lisent pas par la page d'édition", async () => {
    findUnique.mockResolvedValue({ key: "backlinks.vue" });
    expect(await getSettingAction("backlinks.vue")).toBeNull();
    expect(findUnique).not.toHaveBeenCalled();
  });

  it.each(["backlinks.vue", "Backlinks.VUE"])("%s : ni écriture ni suppression", async (key) => {
    const refus = { ok: false, error: expect.stringContaining("console backlinks") };
    expect(await upsertSettingAction({ ok: true }, fd({ key, valueJson: "{}" }))).toEqual(refus);
    expect(await deleteSettingAction({ ok: true }, fd({ key }))).toEqual(refus);
    expect(transaction).not.toHaveBeenCalled();
  });
});
