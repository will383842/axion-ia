import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-pathname": "/fr/secret/annonces/liens" }),
}));

import Layout from "../layout";

const rendre = async (): Promise<string> =>
  renderToStaticMarkup(
    await Layout({
      children: <p>contenu-page</p>,
      params: Promise.resolve({ adminPrefix: "secret" }),
    }),
  );

describe("layout des candidats : l'interrupteur console V10", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("ÉTEINT : rend les pages seules, sans barre, sans peau", async () => {
    vi.stubEnv("APPORTEUR_CONSOLE_V10_ENABLED", undefined as unknown as string);
    expect(await rendre()).toBe("<p>contenu-page</p>");
  });

  it("ALLUMÉ : barre de la section Candidats avant la page, peau V10", async () => {
    vi.stubEnv("APPORTEUR_CONSOLE_V10_ENABLED", "true");
    const html = await rendre();
    expect(html).toContain("admin-ton-dossier admin-ton-apporteurs admin-ton-apporteurs-v10");
    expect(html).toMatch(/aria-current="page"[^>]*>\s*Liens de campagne/);
    expect(html).toContain("Provenance des annonces");
    expect(html).toContain("Tunnel vidéo");
    expect(html.indexOf("Aller à…")).toBeLessThan(html.indexOf("contenu-page"));
  });
});
