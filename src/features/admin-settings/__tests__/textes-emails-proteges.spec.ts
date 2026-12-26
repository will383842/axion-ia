// L7-0 : l'éditeur général des réglages n'écrit ni ne supprime les textes d'e-mails modifiables.
import { describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ transaction: vi.fn(async () => []) }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u1", role: "super_admin" } }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/prisma", () => ({ prisma: { $transaction: h.transaction, setting: {} } }));

import { cleModele } from "@/features/apporteurs-reseau/modeles-emails";
import { CLE_GABARIT_INVITATION } from "@/features/questionnaire-preaudit/gabarit-invitation";

import { deleteSettingAction, upsertSettingAction } from "../actions";

const form = (key: string) => {
  const fd = new FormData();
  fd.set("key", key);
  fd.set("valueJson", "{}");
  return fd;
};

describe("clés des textes d'e-mails", () => {
  it.each([
    [cleModele("apporteur-dossier-lien"), "Apporteurs"],
    [cleModele("apporteur-dossier-lien").toUpperCase(), "Apporteurs"],
    [CLE_GABARIT_INVITATION, "questionnaire avant audit"],
  ])("%s : écriture et suppression refusées, avec le bon écran", async (cle, ecran) => {
    for (const r of [
      await upsertSettingAction({ ok: true }, form(cle)),
      await deleteSettingAction({ ok: true }, form(cle)),
    ]) {
      expect(r.ok).toBe(false);
      expect(!r.ok && r.error).toContain(ecran);
    }
    expect(h.transaction).not.toHaveBeenCalled();
  });
});
