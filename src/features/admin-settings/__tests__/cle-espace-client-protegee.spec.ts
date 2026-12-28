// ADR 0086 : l'éditeur général des réglages n'ouvre ni ne supprime l'interrupteur de l'espace client.
import { expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ transaction: vi.fn(async () => []) }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u1", role: "super_admin" } }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/prisma", () => ({ prisma: { $transaction: h.transaction, setting: {} } }));

import { CLE_ESPACE_CLIENT } from "@/server/espace-client/interrupteur";

import { deleteSettingAction, upsertSettingAction } from "../actions";

it.each([CLE_ESPACE_CLIENT, CLE_ESPACE_CLIENT.toUpperCase()])("%s : refusée", async (cle) => {
  const fd = new FormData();
  fd.set("key", cle);
  fd.set("valueJson", '{"etat":"ouvert"}');
  for (const r of [
    await upsertSettingAction({ ok: true }, fd),
    await deleteSettingAction({ ok: true }, fd),
  ]) {
    expect(!r.ok && r.error).toContain("carte « Espace client »");
  }
  expect(h.transaction).not.toHaveBeenCalled();
});
