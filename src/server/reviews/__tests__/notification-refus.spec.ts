// L13 : l'interrupteur d'e-mail de refus se lit et s'écrit sur la même clé que l'envoi.
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ findUnique: vi.fn(), upsert: vi.fn(), auth: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: { siteSetting: { findUnique: m.findUnique, upsert: m.upsert } },
}));
vi.mock("@/auth", () => ({ auth: m.auth }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { CLE_INTERRUPTEUR_REFUS } from "../envoi-avis";
import { lireNotificationRefus } from "../notification-refus";
import { basculerNotificationRefusAction } from "../actions-interrupteur";

const fd = (actif: boolean) => {
  const f = new FormData();
  f.set("actif", String(actif));
  return f;
};

describe("e-mail à l'auteur d'un avis refusé", () => {
  beforeEach(() => vi.clearAllMocks());
  it("lecture : seul `true` allume ; absent, texte ou erreur = éteint", async () => {
    m.findUnique.mockResolvedValue({ value: true });
    expect(await lireNotificationRefus()).toBe(true);
    m.findUnique.mockResolvedValue({ value: "true" });
    expect(await lireNotificationRefus()).toBe(false);
    m.findUnique.mockResolvedValue(null);
    expect(await lireNotificationRefus()).toBe(false);
    m.findUnique.mockRejectedValue(new Error("x"));
    expect(await lireNotificationRefus()).toBe(false);
  });
  it("écriture : super_admin seulement, sur la clé lue par l'envoi", async () => {
    m.auth.mockResolvedValue({ user: { id: "u1", email: "a@b.c", role: "editor" } });
    const refus = await basculerNotificationRefusAction(undefined, fd(true));
    expect(refus.ok).toBe(false);
    expect(m.upsert).not.toHaveBeenCalled();

    m.auth.mockResolvedValue({ user: { id: "u1", email: "a@b.c", role: "super_admin" } });
    const ok = await basculerNotificationRefusAction(undefined, fd(true));
    expect(ok.ok).toBe(true);
    expect(m.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { key: CLE_INTERRUPTEUR_REFUS },
        update: expect.objectContaining({ value: true }),
      }),
    );
  });
});
