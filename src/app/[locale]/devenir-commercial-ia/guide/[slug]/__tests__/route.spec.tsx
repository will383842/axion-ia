import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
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

  it("aperçu : contenu écrit mais gabarit absent, 404 et jamais d'erreur", async () => {
    const reel = await import("@/features/pages-apporteurs/publication");
    const contenu = await reel.lireContenu(SUJET);
    vi.doMock("@/features/pages-apporteurs/publication", () => ({
      ...reel,
      lireContenu: async () => contenu,
    }));
    const r = await route(true);
    const guide = props("comment-fonctionne-l-apport-d-affaires");
    await expect(r.default(guide)).rejects.toThrow("NOT_FOUND");
    expect(await r.generateMetadata(guide)).toEqual({});
    vi.doUnmock("@/features/pages-apporteurs/publication");
  });

  it("la page hérite de la mise en page du site, sans redéclarer ni en-tête ni pied", async () => {
    const r = await route(true);
    const element = await r.default(props(SUJET));
    const { PageApporteurs } = await import("@/features/pages-apporteurs/gabarits/Page");
    const html = renderToStaticMarkup(await PageApporteurs(element.props));
    expect(html).not.toMatch(/<footer|<main|mentions-legales/);
    // Aucune mise en page intermédiaire : la seule est celle de `[locale]`, qui porte en-tête et pied.
    const app = join(process.cwd(), "src/app/[locale]");
    for (const d of [
      "devenir-commercial-ia",
      "devenir-commercial-ia/guide",
      "devenir-commercial-ia/guide/[slug]",
    ]) {
      for (const f of ["layout.tsx", "template.tsx"])
        expect(existsSync(join(app, d, f))).toBe(false);
    }
    const mise = readFileSync(join(app, "layout.tsx"), "utf8");
    expect(mise).toMatch(/<Header \/>[\s\S]*\{children\}[\s\S]*<Footer \/>/);
  });

  it("aperçu : une page sans contenu reste en 404", async () => {
    const r = await route(true);
    await expect(r.default(props("questions-apporteur-d-affaires"))).rejects.toThrow("NOT_FOUND");
  });
});
