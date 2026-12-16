// @vitest-environment node
// G9-11e : le contrôle en ligne des fiches de la galerie (analyse pure + parcours avec un faux réseau).

import path from "node:path";

import { describe, expect, it, vi } from "vitest";

const script = await import(
  /* @vite-ignore */ path.resolve(process.cwd(), "scripts/image-bank/controle-en-ligne.mjs")
);
const { analyserFiche, controler, extraireLocs, estUneFiche } = script;

const BASE = "https://axion-ia.com";
const URL_FICHE = `${BASE}/fr/galerie/schema-audit`;
const URL_GRENOBLE = `${BASE}/fr/galerie/hero-ville-grenoble-consultant`;

const image = (url: string) => ({
  "@type": "ImageObject",
  "@id": `${url}#image`,
  contentUrl: `${BASE}/images/schema.webp`,
});
const LOGO = { "@type": "ImageObject", "@id": `${BASE}/#logo`, contentUrl: `${BASE}/logo.png` };
const FAQ_LD = { "@type": "FAQPage", mainEntity: [] };
const FAQ_HTML =
  '<section><h2 class="x">Questions fréquentes</h2><dl><div><dt>Libre ?</dt><dd>Oui.</dd></div></dl></section>';

function page({
  url = URL_FICHE,
  graphe = [LOGO, image(url), FAQ_LD] as unknown[],
  corps = "",
  faq = FAQ_HTML,
  tete = '<meta name="robots" content="index, follow, max-image-preview:large"/>',
  ld = "",
} = {}) {
  return `<!doctype html><html><head>${tete}
<script type="application/ld+json">${ld || JSON.stringify({ "@graph": graphe })}</script></head>
<body><nav><a href="/fr/journee-ia">La Journée IA, 1 490 € HT</a></nav><main>${corps}${faq}</main>
<script>self.__next_f.push(["noindex Grenoble 490 € générée par IA"])</script></body></html>`;
}

const codes = (entree: Record<string, unknown>) =>
  analyserFiche({ url: URL_FICHE, statut: 200, robotsEnTete: null, html: page(), ...entree }).map(
    (p: { code: string }) => p.code,
  );

describe("analyserFiche", () => {
  it("accepte une fiche saine (« 1 490 € » et les scripts ne comptent pas)", () => {
    expect(codes({})).toEqual([]);
  });

  it("refuse un statut autre que 200", () => {
    expect(codes({ statut: 404 })).toEqual(["statut"]);
    expect(codes({ statut: 301 })).toEqual(["statut"]);
  });

  it.each([
    "<p>Audit à 490 €</p>",
    "<p>Audit à 490&nbsp;€ HT</p>",
    "<p>Audit 490€</p>",
    "<p>490<!-- --> <!-- -->€</p>",
    "<p>490 euros</p>",
    '<img alt="Audit IA 490 &euro;" src="a.webp">',
  ])("refuse le prix 490 : %s", (corps) => {
    expect(codes({ html: page({ corps }) })).toEqual(["prix-490"]);
  });

  it.each(["<p>1 490 € HT</p>", "<p>1&#x202f;490 €</p>", "<p>2490 €</p>", "<p>490 px</p>"])(
    "ne confond pas avec un autre nombre : %s",
    (corps) => {
      expect(codes({ html: page({ corps }) })).toEqual([]);
    },
  );

  it("voit le prix écrit dans les données structurées", () => {
    const graphe = [{ ...image(URL_FICHE), description: "Audit 490 €" }, FAQ_LD];
    expect(codes({ html: page({ graphe }) })).toEqual(["prix-490"]);
  });

  it.each([
    "<p>Image générée par IA</p>",
    "<p>générée par une intelligence artificielle</p>",
    "<p>Illustration créée avec l&#x27;IA</p>",
    "<p>Visuel généré par l’intelligence artificielle</p>",
    '<meta property="og:image:alt" content="Contenu généré par IA">',
  ])("refuse la mention d'image faite par IA : %s", (corps) => {
    expect(codes({ html: page({ corps }) })).toEqual(["mention-ia"]);
  });

  it("laisse parler des services d'IA", () => {
    const corps = "<p>Une automatisation réalisée avec l'IA par vos équipes.</p>";
    expect(codes({ html: page({ corps }) })).toEqual([]);
  });

  it("refuse Grenoble ailleurs que sur sa propre fiche", () => {
    expect(codes({ html: page({ corps: "<p>Basés à Grenoble</p>" }) })).toEqual(["grenoble"]);
    const html = page({ url: URL_GRENOBLE, corps: "<p>Consultant à Grenoble</p>" });
    expect(codes({ url: URL_GRENOBLE, html })).toEqual([]);
  });

  it("refuse un JSON-LD illisible", () => {
    expect(codes({ html: page({ ld: '{"@graph": [' }) })).toContain("json-ld");
  });

  it("exige l'ImageObject de la fiche, le logo ne suffit pas", () => {
    expect(codes({ html: page({ graphe: [LOGO, FAQ_LD] }) })).toEqual(["image-object"]);
    const autre = image(`${BASE}/fr/galerie/autre`);
    expect(codes({ html: page({ graphe: [autre, FAQ_LD] }) })).toEqual(["image-object"]);
  });

  it("refuse deux FAQPage", () => {
    const graphe = [image(URL_FICHE), FAQ_LD, FAQ_LD];
    expect(codes({ html: page({ graphe }) })).toEqual(["faqpage-multiple"]);
  });

  it("exige une FAQ visible avec au moins une question", () => {
    expect(codes({ html: page({ faq: "" }) })).toEqual(["faq-absente"]);
    const vide = "<section><h2>Questions fréquentes</h2><dl></dl></section><dl><dt>x</dt></dl>";
    expect(codes({ html: page({ faq: vide }) })).toEqual(["faq-absente"]);
  });

  it("refuse noindex, en balise ou en en-tête", () => {
    const tete = '<meta content="noindex, follow" name="robots">';
    expect(codes({ html: page({ tete }) })).toEqual(["noindex"]);
    const google = '<meta name="googlebot" content="none">';
    expect(codes({ html: page({ tete: google }) })).toEqual(["noindex"]);
    expect(codes({ robotsEnTete: "noindex, nofollow" })).toEqual(["noindex"]);
  });
});

describe("plans du site", () => {
  it("lit les <loc> et ne garde que les fiches /fr/galerie/<slug> du site", () => {
    const xml = `<urlset><url><loc>${URL_FICHE}</loc><image:image><image:loc>${BASE}/images/a.webp</image:loc></image:image></url>
<url><loc> ${BASE}/fr/galerie </loc></url></urlset>`;
    expect(extraireLocs(xml)).toEqual([URL_FICHE, `${BASE}/fr/galerie`]);
    expect(estUneFiche(URL_FICHE, BASE)).toBe(true);
    expect(estUneFiche(`${BASE}/fr/galerie`, BASE)).toBe(false);
    expect(estUneFiche(`${URL_FICHE}/telecharger`, BASE)).toBe(false);
    expect(estUneFiche("https://ailleurs.test/fr/galerie/a", BASE)).toBe(false);
  });
});

function reseau(pages: Record<string, { statut?: number; corps: string }>) {
  return vi.fn(async (url: string) => {
    const p = pages[url];
    return new Response(p?.corps ?? "", { status: p ? (p.statut ?? 200) : 404 });
  });
}

const PLANS = {
  [`${BASE}/sitemap-index.xml`]: {
    corps: `<sitemapindex><sitemap><loc>${BASE}/images.xml</loc></sitemap></sitemapindex>`,
  },
  [`${BASE}/images.xml`]: { corps: `<urlset><url><loc>${URL_FICHE}</loc></url></urlset>` },
};

const lancer = (fetch: ReturnType<typeof reseau>) =>
  controler({ base: BASE, delaiMs: 0, fetch, journal: () => {} });

describe("controler", () => {
  it("rend 0 quand tout passe, en lecture seule", async () => {
    const fetch = reseau({ ...PLANS, [URL_FICHE]: { corps: page() } });
    expect(await lancer(fetch)).toMatchObject({ code: 0, visitees: 1, echecs: [] });
    for (const appel of fetch.mock.calls as unknown as [string, RequestInit][]) {
      expect(appel[1].method).toBe("GET");
    }
  });

  it("rend 1 quand une fiche échoue", async () => {
    const bilan = await lancer(reseau(PLANS));
    expect(bilan.code).toBe(1);
    expect(bilan.echecs).toMatchObject([{ url: URL_FICHE }]);
  });

  it("rend 1 si un plan du site manque, même quand les fiches lues passent", async () => {
    const index = `<sitemapindex><sitemap><loc>${BASE}/images.xml</loc></sitemap><sitemap><loc>${BASE}/absent.xml</loc></sitemap></sitemapindex>`;
    const bilan = await lancer(
      reseau({
        ...PLANS,
        [`${BASE}/sitemap-index.xml`]: { corps: index },
        [URL_FICHE]: { corps: page() },
      }),
    );
    expect(bilan.code).toBe(1);
  });

  it("rend 1 si aucune fiche n'est trouvée", async () => {
    const bilan = await lancer(
      reseau({ ...PLANS, [`${BASE}/images.xml`]: { corps: "<urlset></urlset>" } }),
    );
    expect(bilan).toMatchObject({ code: 1, visitees: 0 });
  });

  it("compte une panne réseau sur une fiche comme un échec et continue", async () => {
    const autre = `${BASE}/fr/galerie/autre`;
    const base = reseau({
      ...PLANS,
      [`${BASE}/images.xml`]: {
        corps: `<urlset><loc>${URL_FICHE}</loc><loc>${autre}</loc></urlset>`,
      },
      [autre]: { corps: page({ url: autre }) },
    });
    const fetch = vi.fn(async (url: string) => {
      if (url === URL_FICHE) throw new Error("coupure");
      return base(url);
    });
    const bilan = await lancer(fetch);
    expect(bilan).toMatchObject({ code: 1, visitees: 2 });
    expect(bilan.echecs).toHaveLength(1);
  });
});
