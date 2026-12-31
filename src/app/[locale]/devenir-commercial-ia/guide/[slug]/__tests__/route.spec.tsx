import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const SUJET = "combien-gagne-un-apporteur-d-affaires";
const FERMEE = "recommander-la-journee-ia-industriel";

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
vi.mock("next-intl/server", () => ({ setRequestLocale: () => undefined }));

/** Base factice : par défaut aucune ligne, donc les quatorze pages du code. */
const base = vi.hoisted(() => ({
  lignes: [] as Array<{ key: string; value: unknown }>,
  panne: false,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    setting: {
      findMany: async () => {
        if (base.panne) throw new Error("base en panne");
        return base.lignes;
      },
    },
  },
}));
const ligne = (slug: string) => ({
  key: `apporteurs_pages.page.${slug}`,
  value: { date: "2027-02-01", ouverteLe: "2027-02-01T09:00:00.000Z", vague: "vague-2" },
});

const props = (slug: string, locale = "fr") => ({ params: Promise.resolve({ locale, slug }) });

async function route(apercu: boolean) {
  vi.resetModules();
  vi.doMock("@/lib/refonte/apercu", () => ({ lireApercu: async () => apercu }));
  return import("../page");
}

afterEach(() => {
  vi.doUnmock("@/lib/refonte/apercu");
  base.lignes = [];
  base.panne = false;
  delete (globalThis as { apporteursPagesOuvertes?: unknown }).apporteursPagesOuvertes;
});

describe("route des guides apporteurs", () => {
  it("une adresse construite par page ouverte", async () => {
    const r = await route(false);
    const { PAGES_OUVERTES } = await import("@/features/pages-apporteurs/interrupteurs");
    const slugs = (await r.generateStaticParams()).map((p) => p.slug);
    expect(slugs.sort()).toEqual([...PAGES_OUVERTES].sort());
  });

  it("public : une page ouverte s'affiche, indexable", async () => {
    const r = await route(false);
    const meta = await r.generateMetadata(props(SUJET));
    expect(JSON.stringify(meta.robots ?? {})).not.toContain('"index":false');
    expect(String(meta.alternates?.canonical)).toContain(`/guide/${SUJET}`);
    await expect(r.default(props(SUJET))).resolves.toBeTruthy();
  });

  it.each([
    [FERMEE, "fr"],
    [SUJET, "en"],
    ["inconnu", "fr"],
  ])("public : %s (%s) répond 404", async (slug, locale) => {
    const r = await route(false);
    await expect(r.default(props(slug, locale))).rejects.toThrow("NOT_FOUND");
    expect(await r.generateMetadata(props(slug, locale))).toEqual({});
  });

  it("aperçu administrateur : rendue, en noindex", async () => {
    const r = await route(true);
    expect((await r.generateMetadata(props(FERMEE))).robots).toEqual({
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
    const { PAGES_OUVERTES } = await import("@/features/pages-apporteurs/interrupteurs");
    for (const [, slug] of html.matchAll(/\/devenir-commercial-ia\/guide\/([a-z0-9-]+)/g))
      expect(PAGES_OUVERTES).toContain(slug);
    expect(html).not.toMatch(/emplacement|à créer|affiché seulement si|\{\{/i);
    expect(html).toContain('type="application/ld+json"');
    expect(html).not.toContain("<script src");
  });

  it("aperçu : contenu écrit mais gabarit absent, 404 et jamais d'erreur", async () => {
    const reel = await import("@/features/pages-apporteurs/publication");
    const contenu = await reel.lireContenu(FERMEE);
    vi.doMock("@/features/pages-apporteurs/publication", () => ({
      ...reel,
      lireContenu: async () => contenu,
      gabaritExiste: async () => false,
    }));
    const r = await route(true);
    const guide = props(FERMEE);
    await expect(r.default(guide)).rejects.toThrow("NOT_FOUND");
    expect(await r.generateMetadata(guide)).toEqual({});
    vi.doUnmock("@/features/pages-apporteurs/publication");
  });

  it("aperçu : chaque page écrite se dessine, avec un seul titre et son étiquette de rendez-vous", async () => {
    const r = await route(true);
    const { REGISTRE } = await import("@/features/pages-apporteurs/registre");
    const { lireContenu } = await import("@/features/pages-apporteurs/publication");
    const { PageApporteurs } = await import("@/features/pages-apporteurs/gabarits/Page");
    let ecrites = 0;
    for (const e of REGISTRE) {
      if (!(await lireContenu(e.slug))) continue;
      ecrites += 1;
      const element = await r.default(props(e.slug));
      const html = renderToStaticMarkup(await PageApporteurs(element.props));
      expect(html.match(/<h1/g), e.slug).toHaveLength(1);
      expect(html, e.slug).toContain(`/fr/appel/apporteur?depuis=${e.depuis}`);
      expect(html, e.slug).toMatch(/<svg/);
      expect(html, e.slug).not.toMatch(/\{\{|undefined|\[object/);
    }
    expect(ecrites).toBeGreaterThanOrEqual(27);
    // Une centaine de pages dessinées à la suite : le délai par défaut est trop court sur un PC chargé.
  }, 60_000);

  it("la page hérite de la mise en page du site, sans redéclarer ni en-tête ni pied", async () => {
    const r = await route(true);
    const element = await r.default(props(SUJET));
    const { PageApporteurs } = await import("@/features/pages-apporteurs/gabarits/Page");
    const html = renderToStaticMarkup(await PageApporteurs(element.props));
    // Les données structurées citent la page de licence de l'image (mentions légales) : seul le HTML visible compte.
    const visible = html.replace(/<script type="application\/ld\+json">.*?<\/script>/gs, "");
    expect(visible).not.toMatch(/<footer|<main|mentions-legales/);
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
    const reel = await import("@/features/pages-apporteurs/publication");
    vi.doMock("@/features/pages-apporteurs/publication", () => ({
      ...reel,
      lireContenu: async () => null,
    }));
    const r = await route(true);
    await expect(r.default(props(FERMEE))).rejects.toThrow("NOT_FOUND");
    vi.doUnmock("@/features/pages-apporteurs/publication");
  });

  it("page ouverte en base : servie, indexable, datée du jour d'ouverture", async () => {
    base.lignes = [ligne("devenir-apporteur-d-affaires-dans-l-ia")];
    const r = await route(false);
    const guide = props("devenir-apporteur-d-affaires-dans-l-ia");
    const meta = await r.generateMetadata(guide);
    expect(JSON.stringify(meta.robots ?? {})).not.toContain('"index":false');
    const element = await r.default(guide);
    const { PageApporteurs } = await import("@/features/pages-apporteurs/gabarits/Page");
    const html = renderToStaticMarkup(await PageApporteurs(element.props));
    expect(html).toContain('"datePublished":"2027-02-01"');
  });

  it("base en panne sans mémoire : les pages du code restent servies, les autres lèvent sans 404", async () => {
    base.panne = true;
    const r = await route(false);
    await expect(r.default(props(SUJET))).resolves.toBeTruthy();
    await expect(r.default(props("devenir-apporteur-d-affaires-dans-l-ia"))).rejects.toThrow(
      "base en panne",
    );
    await expect(r.default(props("primes-et-challenges-apporteur-d-affaires"))).rejects.toThrow(
      "NOT_FOUND",
    );
  });
});
