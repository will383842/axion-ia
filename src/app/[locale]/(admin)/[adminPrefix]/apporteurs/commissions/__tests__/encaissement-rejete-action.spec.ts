// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ role: "super_admin" as string | null, rejeter: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/auth", () => ({
  auth: async () => (h.role ? { user: { id: "u1", role: h.role } } : null),
}));
vi.mock("@/features/apporteurs-reseau/facturation", () => ({ rejeterEncaissement: h.rejeter }));

import { rejeterEncaissementAction } from "../encaissement-rejete-action";

const appel = (confirmer = "oui") => {
  const fd = new FormData();
  fd.set("paymentId", "11111111-1111-4111-8111-111111111111");
  fd.set("motif", "Chèque revenu impayé");
  fd.set("confirmer", confirmer);
  return rejeterEncaissementAction({ etat: "initial" }, fd);
};

beforeEach(() => {
  h.role = "super_admin";
  h.rejeter.mockReset().mockResolvedValue({ ok: true, message: "ok" });
});

describe("encaissement rejeté : garde côté serveur", () => {
  it.each([null, "admin", "editor", "viewer"])("rôle %s : refusé, rien n'est appelé", async (r) => {
    h.role = r;
    expect((await appel()).etat).toBe("erreur");
    expect(h.rejeter).not.toHaveBeenCalled();
  });

  it("sans confirmation : refusé ; super administrateur confirmé : appelé une fois", async () => {
    expect((await appel("")).etat).toBe("erreur");
    expect(h.rejeter).not.toHaveBeenCalled();
    expect((await appel()).etat).toBe("ok");
    expect(h.rejeter).toHaveBeenCalledTimes(1);
  });
});
