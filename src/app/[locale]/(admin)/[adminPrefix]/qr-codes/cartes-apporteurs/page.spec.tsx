import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.fn();
vi.mock("@/auth", () => ({ auth: () => auth() }));
vi.mock("next/navigation", () => ({
  redirect: (u: string) => {
    throw new Error(`REDIRECT:${u}`);
  },
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
const lister = vi.fn(async () => []);
vi.mock("@/features/admin-qr-codes/cartes-apporteurs", () => ({
  listerCartesApporteurs: () => lister(),
}));
vi.mock("@/features/admin-qr-codes/actions", () => ({ basculerCarteApporteurAction: vi.fn() }));

import Page from "./page";

const params = Promise.resolve({ locale: "fr", adminPrefix: "gestion" });

describe("console — cartes de visite des apporteurs : contrôle de rôle côté serveur", () => {
  beforeEach(() => {
    auth.mockReset();
    lister.mockClear();
  });

  it("sans session : redirige vers la connexion, sans lire les cartes", async () => {
    auth.mockResolvedValue(null);
    await expect(Page({ params })).rejects.toThrow("REDIRECT:/fr/gestion/login");
    expect(lister).not.toHaveBeenCalled();
  });

  it.each(["client", "student", "partner", undefined])(
    "connecté avec le rôle %s : 404, sans lire les cartes",
    async (role) => {
      auth.mockResolvedValue({ user: { id: "u", role } });
      await expect(Page({ params })).rejects.toThrow("NOT_FOUND");
      expect(lister).not.toHaveBeenCalled();
    },
  );

  it.each(["responsable_qualite", "secretaire", "reader"])(
    "rôle %s : un refus nommé avec un titre lisible, sans lire les cartes",
    async (role) => {
      auth.mockResolvedValue({ user: { id: "u", role } });
      const html = renderToStaticMarkup(await Page({ params }));
      expect(html).toMatch(/<h1[^>]*>\s*Cet écran ne vous est pas ouvert\s*<\/h1>/);
      expect(lister).not.toHaveBeenCalled();
    },
  );

  it.each(["super_admin", "admin", "editor"])("rôle %s : la page se rend", async (role) => {
    auth.mockResolvedValue({ user: { id: "u", role } });
    await expect(Page({ params })).resolves.toBeTruthy();
    expect(lister).toHaveBeenCalledOnce();
  });
});
