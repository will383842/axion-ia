/** L'aperçu apporteur donne les liens des pièces selon le rôle de la session. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ session: null as unknown, roleRecu: [] as unknown[] }));

vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({ auth: async () => h.session }));
vi.mock("@/lib/email/templates", () => ({
  renderEmailTemplate: async () => ({ subject: "s", html: "<p>b</p>", text: "b" }),
}));
vi.mock("@/lib/email/enveloppe", () => ({
  enveloppeExpedition: () => ({ from: "a@b.fr", replyTo: "a@b.fr" }),
}));
vi.mock("@/server/auth/garde-route-console", () => ({ prefixeAdminAttendu: () => "adm" }));
vi.mock("@/server/email/pieces-jointes-apercu", () => ({
  piecesJointesPourApercu: async (_a: unknown, _p: unknown, role: unknown) => {
    h.roleRecu.push(role);
    return [];
  },
}));

import { apercuMasque } from "../apercu-masque";

const appeler = () =>
  apercuMasque("apporteur-releve" as never, "fr", {} as never, "x@y.fr", [
    { filename: "f.pdf", r2Key: "apporteurs/releves/a/1.pdf" },
  ]);

beforeEach(() => {
  h.roleRecu = [];
});

describe("apercuMasque : rôle transmis aux pièces jointes", () => {
  it.each(["super_admin", "admin", "responsable_qualite", "secretaire", "editor", "reader"])(
    "%s",
    async (role) => {
      h.session = { user: { id: "u1", role } };
      await appeler();
      expect(h.roleRecu).toEqual([role]);
    },
  );

  it("sans session : aucun rôle", async () => {
    h.session = null;
    await appeler();
    expect(h.roleRecu).toEqual([null]);
  });
});
