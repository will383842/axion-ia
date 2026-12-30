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

const LIGNE = {
  code: "0123456789",
  apporteur: "Camille Exemple",
  url: "https://example.com/c/0123456789",
  etat: "en-ligne",
  desactive: false,
};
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

  it.each(["editor", "reader"])(
    "rôle %s : un refus nommé avec un titre lisible, sans lire les cartes",
    async (role) => {
      auth.mockResolvedValue({ user: { id: "u", role } });
      const html = renderToStaticMarkup(await Page({ params }));
      expect(html).toMatch(/<h1[^>]*>\s*Cet écran ne vous est pas ouvert\s*<\/h1>/);
      expect(lister).not.toHaveBeenCalled();
    },
  );

  it.each(["super_admin", "admin"])("rôle %s : lit et peut désactiver", async (role) => {
    auth.mockResolvedValue({ user: { id: "u", role } });
    lister.mockResolvedValueOnce([LIGNE] as never);
    expect(renderToStaticMarkup(await Page({ params }))).toContain("Désactiver");
  });

  it.each(["responsable_qualite", "secretaire"])(
    "rôle %s : lit les cartes, sans le bouton de désactivation",
    async (role) => {
      auth.mockResolvedValue({ user: { id: "u", role } });
      lister.mockResolvedValueOnce([LIGNE] as never);
      const html = renderToStaticMarkup(await Page({ params }));
      expect(html).toContain("Camille Exemple");
      expect(html).not.toContain("Désactiver");
    },
  );

  it.each([
    ["admin", true],
    ["secretaire", false],
  ])("nouveau dessin, rôle %s : mêmes droits sur le geste", async (role, peut) => {
    vi.stubEnv("APPORTEUR_CONSOLE_V10_ENABLED", "true");
    vi.stubEnv("APPORTEUR_CONSOLE_DESSIN_ENABLED", "true");
    auth.mockResolvedValue({ user: { id: "u", role } });
    lister.mockResolvedValueOnce([LIGNE] as never);
    const html = renderToStaticMarkup(await Page({ params }));
    vi.unstubAllEnvs();
    expect(html).toContain("Cartes de visite des apporteurs");
    expect(html).toContain("Camille Exemple");
    expect(html.includes("Désactiver")).toBe(peut);
  });
});
