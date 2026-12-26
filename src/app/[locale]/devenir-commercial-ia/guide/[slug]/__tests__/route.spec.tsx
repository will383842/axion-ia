import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const SUJET = "combien-gagne-un-apporteur-d-affaires";

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
vi.mock("next-intl/server", () => ({ setRequestLocale: () => undefined }));

const props = (slug: string, locale = "fr") => ({ params: Promise.resolve({ locale, slug }) });

async function route(apercu: boolean) {
  vi.resetModules();
  vi.doMock("@/lib/refonte/apercu", () => ({ lireApercu: async () => apercu }));
  return import("../page");
}

afterEach(() => vi.doUnmock("@/lib/refonte/apercu"));

describe("route des guides apporteurs, tout éteint", () => {
  it("aucune adresse construite", async () => {
    const r = await route(false);
    expect(await r.generateStaticParams()).toEqual([]);
  });

  it.each([
    [SUJET, "fr"],
    [SUJET, "en"],
    ["inconnu", "fr"],
  ])("public : %s (%s) répond 404", async (slug, locale) => {
    const r = await route(false);
    await expect(r.default(props(slug, locale))).rejects.toThrow("NOT_FOUND");
    expect(await r.generateMetadata(props(slug, locale))).toEqual({});
  });

  it("aperçu administrateur : rendue, en noindex", async () => {
    const r = await route(true);
    expect((await r.generateMetadata(props(SUJET))).robots).toEqual({
      index: false,
      follow: false,
    });
    const element = await r.default(props(SUJET));
    const { PageApporteurs } = await import("@/features/pages-apporteurs/gabarits/Page");
    const html = renderToStaticMarkup(await PageApporteurs(element.props));
    expect(html).toContain(`/fr/appel/apporteur?depuis=aa-commission`);
    expect((html.match(/<h1/g) ?? []).length).toBe(1);
    // Bouton dans la première colonne du héros, avant l'illustration.
    const bouton = html.indexOf("aa-btn");
    expect(bouton).toBeGreaterThan(html.indexOf("aa-hero-t"));
    expect(bouton).toBeLessThan(html.indexOf("aa-vis"));
    // Aucun lien vers une page fermée, aucun texte de maquette, aucun jeton.
    expect(html).not.toContain("/guide/simulateur");
    expect(html).not.toMatch(/emplacement|à créer|affiché seulement si|\{\{/i);
    expect(html).toContain('type="application/ld+json"');
    expect(html).not.toContain("<script src");
  });

  it("aperçu : une page sans contenu reste en 404", async () => {
    const r = await route(true);
    await expect(r.default(props("questions-apporteur-d-affaires"))).rejects.toThrow("NOT_FOUND");
  });
});
