/**
 * REFONTE-568 : textes alternatifs du catalogue, liens avec les affiches, et retour arrière cohérent (clé `catalogue`
 * à « ancienne » : la page sort du plan du site, du recensement, du pied, des fichiers llms et d'IndexNow).
 */
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next-intl/server", () => ({ setRequestLocale: () => undefined }));
vi.mock("@/lib/refonte/apercu", () => ({ lireApercu: async () => false }));
vi.mock("@/components/nav/Breadcrumbs", () => ({ Breadcrumbs: () => null }));
vi.mock("@/components/marketing/Cta", () => ({ Cta: () => null }));
vi.mock("@/server/reviews/presence", () => ({ avisPubliesStrict: async () => true }));

afterEach(() => {
  vi.doUnmock("@/lib/refonte/pages");
  vi.resetModules();
});

/** Recharge les modules avec la clé `catalogue` dans l'état voulu. */
async function avecCle(etat: "ancienne" | "nouvelle") {
  vi.resetModules();
  const reel = await vi.importActual<typeof import("@/lib/refonte/pages")>("@/lib/refonte/pages");
  const REFONTE = { ...reel.REFONTE, pages: { ...reel.REFONTE.pages, catalogue: etat } };
  vi.doMock("@/lib/refonte/pages", () => ({ ...reel, REFONTE }));
  return REFONTE;
}

const corpsCatalogue = async () => {
  const { CorpsCatalogue2027 } = await import("@/app/[locale]/catalogue/_v2027/Corps");
  return renderToStaticMarkup(<CorpsCatalogue2027 />);
};
const corpsAffiches = async () => {
  const { CorpsAffiches2027 } = await import("@/app/[locale]/affiches-ia/_v2027/Corps");
  return renderToStaticMarkup(<CorpsAffiches2027 />);
};

describe("textes alternatifs des dessins du catalogue", () => {
  it("chaque dessin porteur d'information a sa phrase, propre à lui ; seul le décor reste vide", async () => {
    const html = await corpsCatalogue();
    const images = [...html.matchAll(/<img\b[^>]*>/g)]
      .map((m) => m[0])
      .filter((i) => i.includes("/refonte/pages/catalogue/"))
      .map((i) => ({
        nom: /\/catalogue\/([\w-]+)\.(?:jpg|svg)/.exec(i)![1]!,
        alt: /\salt="([^"]*)"/.exec(i)![1]!,
      }));
    expect(images.length).toBe(17);
    expect(images.filter((i) => i.alt === "").map((i) => i.nom)).toEqual(["questions"]);
    const alts = images.map((i) => i.alt).filter(Boolean);
    expect(new Set(alts).size).toBe(alts.length);
    for (const a of alts) {
      expect(a.length, a).toBeGreaterThan(30);
      expect(a.length, a).toBeLessThanOrEqual(125);
      expect(a).not.toMatch(/—|\d\s?€|Axion-IA(?!\.com)/);
    }
  });
});

describe("liens entre le catalogue et les affiches", () => {
  it("le catalogue mène aux affiches, et retour", async () => {
    await avecCle("nouvelle");
    expect(await corpsCatalogue()).toContain('href="/fr/affiches-ia"');
    expect(await corpsAffiches()).toContain('href="/fr/catalogue"');
  });
});

describe.each(["nouvelle", "ancienne"] as const)("clé catalogue « %s »", (etat) => {
  const ouvert = etat === "nouvelle";

  it("plan du site XML, plan du site HTML, IndexNow et llms suivent la clé", async () => {
    await avecCle(etat);
    const { pageStatiqueAuPlan } = await import("@/lib/seo/indexabilite-plan");
    expect(pageStatiqueAuPlan("/catalogue")).toBe(ouvert);
    const { STRATEGIC_PATHS } = await import("@/lib/seo/indexnow-chemins");
    expect(STRATEGIC_PATHS.includes("/catalogue")).toBe(ouvert);
    const { RUBRIQUES } = await import("@/app/[locale]/plan-du-site/_v2027/contenu-2027");
    const liens = RUBRIQUES.flatMap((r) => r.liens.map((l) => l.href));
    expect(liens.includes("/fr/catalogue")).toBe(ouvert);
    const { PAGE_CATALOGUE_EN_BREF, PAGES_REFERENCE_EN_BREF, lignesEnBrefLlms } =
      await import("@/app/_llms/pages-en-bref");
    expect(PAGES_REFERENCE_EN_BREF).toContain(PAGE_CATALOGUE_EN_BREF);
    const lignes = lignesEnBrefLlms([PAGE_CATALOGUE_EN_BREF], "https://exemple.test");
    expect(lignes.join()).toContain(ouvert ? "(https://exemple.test/fr/catalogue): " : "");
    expect(lignes).toHaveLength(ouvert ? 1 : 0);
  });

  it("le lien depuis les affiches et le pied de page suivent la clé", async () => {
    await avecCle(etat);
    expect((await corpsAffiches()).includes('href="/fr/catalogue"')).toBe(ouvert);
    const { catalogueOuvert } = await import("@/lib/refonte/catalogue-ouvert");
    const { RESSOURCES_PIED, filtrer } = await import("@/components/nav/v2027/nav-registre");
    const ids = filtrer(RESSOURCES_PIED, {
      isFr: true,
      avis: true,
      cas: true,
      catalogue: catalogueOuvert(),
    }).map((l) => l.id);
    expect(ids.includes("catalogue")).toBe(ouvert);
  });

  it("le recensement la dit redirigée quand la clé est fermée", async () => {
    const REFONTE = await avecCle(etat);
    const { appliquerInterrupteurs } = await import("@/server/site-explorer/route-enumerator");
    const { RAISONS_HORS_INDEX } = await import("@/server/site-explorer/raisons-hors-index");
    const [r] = await appliquerInterrupteurs(
      [
        {
          pathPattern: "/fr/catalogue",
          pathRendered: "/fr/catalogue",
          pathSlug: null,
          type: "static",
          section: null,
          source: "filesystem",
        },
      ],
      REFONTE.pages,
    );
    expect(r!.raisonHorsIndex).toBe(ouvert ? undefined : RAISONS_HORS_INDEX.redirigee);
  });
});
