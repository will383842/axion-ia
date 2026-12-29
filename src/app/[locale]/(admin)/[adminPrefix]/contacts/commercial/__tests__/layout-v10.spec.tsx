import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ chemin: "/fr/secret/annonces/liens" as string | null }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { role: "admin" } }) }));
vi.mock("next/navigation", () => ({ usePathname: () => h.chemin }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(h.chemin === null ? {} : { "x-pathname": h.chemin }),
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
  afterEach(() => {
    vi.unstubAllEnvs();
    h.chemin = "/fr/secret/annonces/liens";
  });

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

  it("ALLUMÉ, en-tête x-pathname ABSENT : rendu explicite, aucune page active, le contenu reste servi", async () => {
    vi.stubEnv("APPORTEUR_CONSOLE_V10_ENABLED", "true");
    h.chemin = null;
    const html = await rendre();
    expect(html).toContain("contenu-page");
    expect(html).toContain("Aller à…");
    // Repli explicite : section par défaut « Apporteurs », aucun onglet marqué actif.
    expect(html).not.toMatch(/<a[^>]*aria-current="page"/);
    expect(html).toMatch(/<span aria-current="page"[^>]*>Apporteurs<\/span>/);
  });

  it("nouveau dessin ÉTEINT ou mal saisi : la console V10 à l'octet près", async () => {
    vi.stubEnv("APPORTEUR_CONSOLE_V10_ENABLED", "true");
    const sans = await rendre();
    for (const valeur of ["", "TRUE", "1"]) {
      vi.stubEnv("APPORTEUR_CONSOLE_DESSIN_ENABLED", valeur);
      expect(await rendre()).toBe(sans);
    }
    expect(sans).not.toContain("console-dessin");
  });

  it("nouveau dessin ALLUMÉ : la peau est posée, la page reste servie", async () => {
    vi.stubEnv("APPORTEUR_CONSOLE_V10_ENABLED", "true");
    vi.stubEnv("APPORTEUR_CONSOLE_DESSIN_ENABLED", "true");
    const html = await rendre();
    expect(html).toContain("console-dessin");
    expect(html).toContain("contenu-page");
  });
});
