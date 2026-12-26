// @vitest-environment node
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { GuideArticleView } from "@/server/content-gen/guides/loader";
import { etapesMarquees } from "@/server/content-gen/guides/etapes-marquees";

const charger = vi.hoisted(() => vi.fn());
vi.mock("@/server/content-gen/guides/loader", () => ({ loadGuideForView: charger }));
vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: vi.fn(async () => true),
  avecApercu: vi.fn(),
}));
vi.mock("@/i18n/navigation", () => ({
  Link: () => null,
  usePathname: () => "/",
  useRouter: () => ({}),
  redirect: vi.fn(),
  getPathname: () => "/",
}));
vi.mock("next-intl/server", () => ({ setRequestLocale: vi.fn() }));
vi.mock("../_v2027/Corps", () => ({
  CorpsGuide2027: ({ slug }: { slug: string }) => <section>corps {slug}</section>,
}));

import GuidePiliersPage from "../page";

const CORPS =
  '<h2 data-section="etape-guide" id="etape-1">Étape 1 : Cadrer</h2><p>Coût &lt;b&gt; &amp; délai.</p>' +
  '<h2 data-section="etape-guide" id="etape-2">Étape 2 : Tester</h2><p>Essayer.</p>' +
  '<h2 data-section="etape-guide" id="etape-3">Étape 3 : Déployer</h2><p>Former.</p>';

async function rendre(vue: Partial<GuideArticleView>): Promise<string> {
  charger.mockResolvedValue({ slug: "guide-x", title: "Mon guide", ...vue });
  const page = await GuidePiliersPage({
    params: Promise.resolve({ locale: "fr", slug: "guide-x" }),
  });
  return renderToStaticMarkup(page as ReactElement);
}

const lireHowTo = (html: string) =>
  JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)![1]!);

beforeEach(() => vi.clearAllMocks());

describe("page guide — HowTo des étapes marquées", () => {
  it("guide sans marqueur : sortie identique à celle d'avant", async () => {
    expect(await rendre({})).toBe("<section>corps guide-x</section>");
  });

  it("une seule étape marquée : pas de HowTo, sortie identique", async () => {
    const etapesAffichees = etapesMarquees(CORPS).slice(0, 1);
    expect(await rendre({ etapesAffichees })).toBe("<section>corps guide-x</section>");
  });

  it("étape sans texte : pas de HowTo", async () => {
    const etapesAffichees = etapesMarquees(CORPS.replace("<p>Essayer.</p>", ""));
    expect(await rendre({ etapesAffichees })).toBe("<section>corps guide-x</section>");
  });

  it("étapes marquées : un HowTo dans l'ordre, au texte exactement affiché", async () => {
    const html = await rendre({ etapesAffichees: etapesMarquees(CORPS) });
    expect(html.endsWith("<section>corps guide-x</section>")).toBe(true);
    const howTo = lireHowTo(html);
    expect(howTo["@type"]).toBe("HowTo");
    const url = howTo.url as string;
    expect(url).toMatch(/\/fr\/guides\/guide-x$/);
    expect(howTo.step).toEqual([
      {
        "@type": "HowToStep",
        position: 1,
        name: "Étape 1 : Cadrer",
        text: "Coût <b> & délai.",
        url: `${url}#etape-1-cadrer`,
      },
      {
        "@type": "HowToStep",
        position: 2,
        name: "Étape 2 : Tester",
        text: "Essayer.",
        url: `${url}#etape-2-tester`,
      },
      {
        "@type": "HowToStep",
        position: 3,
        name: "Étape 3 : Déployer",
        text: "Former.",
        url: `${url}#etape-3-deployer`,
      },
    ]);
  });

  it("deux étapes (pas de sommaire réécrit) : les ancres d'origine sont gardées", async () => {
    const deux = etapesMarquees(CORPS.slice(0, CORPS.lastIndexOf("<h2")));
    const howTo = lireHowTo(await rendre({ etapesAffichees: deux }));
    expect(howTo.step.map((e: { url: string }) => e.url.split("#")[1])).toEqual([
      "etape-1",
      "etape-2",
    ]);
  });
});
