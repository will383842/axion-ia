// @vitest-environment node
// G9-11e : le contrôle en ligne des fiches de la galerie (analyse pure + parcours avec un faux réseau).

import path from "node:path";

import { describe, expect, it, vi } from "vitest";

import robots from "@/app/robots";
import { AGENTS_IA_AUTORISES } from "@/lib/seo/robots-agents";

const script = await import(
  /* @vite-ignore */ path.resolve(process.cwd(), "scripts/image-bank/controle-en-ligne.mjs")
);
const {
  ROBOTS_IA,
  analyserFiche,
  analyserImage,
  analyserPage,
  controler,
  estDeLaGalerie,
  estUneFiche,
  extraireEntrees,
  extraireLocs,
  lireImage,
  lireRobotsTxt,
  robotAutorise,
} = script;

const BASE = "https://axion-ia.com";
const URL_FICHE = `${BASE}/fr/galerie/schema-audit`;
const URL_GRENOBLE = `${BASE}/fr/galerie/hero-ville-grenoble-consultant`;

const URL_IMAGE = `${BASE}/images/schema.webp`;
const image = (url: string): Record<string, unknown> => ({
  "@type": "ImageObject",
  "@id": `${url}#image`,
  contentUrl: URL_IMAGE,
  name: "Schéma",
  description: "Un schéma d'audit",
  width: { "@type": "QuantitativeValue", value: 1200 },
  height: { "@type": "QuantitativeValue", value: 630 },
  creator: { "@id": `${BASE}/#organization` },
  copyrightNotice: "© 2026",
  license: "https://creativecommons.org/licenses/by/4.0/",
  acquireLicensePage: url,
});
const FIL = { "@type": "BreadcrumbList", itemListElement: [] };

/** WebP sans perte minimal : en-tête exact, taille RIFF juste, dimensions voulues. */
function webp(largeur = 1200, hauteur = 630): Buffer {
  const o = Buffer.alloc(60);
  o.write("RIFF", 0, "latin1");
  o.writeUInt32LE(o.length - 8, 4);
  o.write("WEBPVP8L", 8, "latin1");
  o.writeUInt32LE(o.length - 20, 16);
  o[20] = 0x2f;
  o.writeUInt32LE((largeur - 1) | ((hauteur - 1) << 14), 21);
  return o;
}
const LOGO = { "@type": "ImageObject", "@id": `${BASE}/#logo`, contentUrl: `${BASE}/logo.png` };
const FAQ_LD = { "@type": "FAQPage", mainEntity: [] };
const FAQ_HTML =
  '<section><h2 class="x">Questions fréquentes</h2><dl><div><dt>Libre ?</dt><dd>Oui.</dd></div></dl></section>';

function page({
  url = URL_FICHE,
  graphe = [LOGO, image(url), FAQ_LD, FIL],
  corps = "",
  faq = FAQ_HTML,
  tete = '<meta name="robots" content="index, follow, max-image-preview:large"/>',
  ld = "",
  h1 = "<h1>Schéma</h1>",
  canonique = `<link rel="canonical" href="${url}"/>`,
}: {
  url?: string;
  graphe?: unknown[];
  corps?: string;
  faq?: string;
  tete?: string;
  ld?: string;
  h1?: string;
  canonique?: string;
} = {}) {
  return `<!doctype html><html><head>${tete}${canonique}
<script type="application/ld+json">${ld || JSON.stringify({ "@graph": graphe })}</script></head>
<body><nav><a href="/fr/journee-ia">La Journée IA, 1 490 € HT</a></nav><main>${h1}${corps}${faq}</main>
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
    const graphe = [{ ...image(URL_FICHE), description: "Audit 490 €" }, FAQ_LD, FIL];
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
    expect(codes({ html: page({ graphe: [LOGO, FAQ_LD, FIL] }) })).toEqual(["image-object"]);
    const autre = image(`${BASE}/fr/galerie/autre`);
    expect(codes({ html: page({ graphe: [autre, FAQ_LD, FIL] }) })).toEqual(["image-object"]);
  });

  it("refuse deux FAQPage", () => {
    const graphe = [image(URL_FICHE), FAQ_LD, FAQ_LD, FIL];
    expect(codes({ html: page({ graphe }) })).toEqual(["faqpage-multiple"]);
  });

  it("exige une FAQ visible avec au moins une question", () => {
    expect(codes({ html: page({ faq: "" }) })).toEqual(["faq-absente"]);
    const vide = "<section><h2>Questions fréquentes</h2><dl></dl></section><dl><dt>x</dt></dl>";
    expect(codes({ html: page({ faq: vide }) })).toEqual(["faq-absente"]);
  });

  it("reconnaît la FAQ du site actuel : titre en deux morceaux, questions en <details>", () => {
    const faq = (question: string) =>
      `<section><h2 id="t-faq">Questions <em>fréquentes</em></h2><div class="p27-faq"><details name="faq-image"><summary data-faq-q="true">${question}</summary><p>Oui.</p></details></div></section>`;
    expect(codes({ html: page({ faq: faq("Libre ?") }) })).toEqual([]);
    expect(codes({ html: page({ faq: faq("") }) })).toEqual(["faq-absente"]);
  });

  it("laisse le siège légal dans le nœud de l'entreprise, et lui seul", () => {
    const address = { "@type": "PostalAddress", addressLocality: "Grenoble" };
    const entreprise = { "@type": "Organization", "@id": `${BASE}/#organization`, address };
    const base = [image(URL_FICHE), FAQ_LD, FIL];
    expect(codes({ html: page({ graphe: [...base, entreprise] }) })).toEqual([]);
    const lieu = { ...image(URL_FICHE), contentLocation: { "@type": "Place", address } };
    expect(codes({ html: page({ graphe: [lieu, FAQ_LD, FIL, entreprise] }) })).toEqual([
      "grenoble",
    ]);
  });

  it("refuse noindex, en balise ou en en-tête", () => {
    const tete = '<meta content="noindex, follow" name="robots">';
    expect(codes({ html: page({ tete }) })).toEqual(["noindex"]);
    const google = '<meta name="googlebot" content="none">';
    expect(codes({ html: page({ tete: google }) })).toEqual(["noindex"]);
    expect(codes({ robotsEnTete: "noindex, nofollow" })).toEqual(["noindex"]);
    expect(codes({ robotsEnTete: "none" })).toEqual(["noindex"]);
    expect(codes({ robotsEnTete: "googlebot: nofollow, noindex" })).toEqual(["noindex"]);
  });

  it("ne prend pas « max-image-preview:none » pour un noindex", () => {
    const tete = '<meta name="robots" content="index, max-image-preview:none">';
    expect(codes({ html: page({ tete }) })).toEqual([]);
    expect(codes({ robotsEnTete: "max-image-preview: none" })).toEqual([]);
  });

  it("exige un seul h1, non vide", () => {
    expect(codes({ html: page({ h1: "" }) })).toEqual(["h1"]);
    expect(codes({ html: page({ h1: "<h1>A</h1><h1>B</h1>" }) })).toEqual(["h1"]);
    expect(codes({ html: page({ h1: "<h1><span> </span></h1>" }) })).toEqual(["h1"]);
    expect(codes({ html: page({ h1: "<!-- <h1>B</h1> --><h1>A</h1>" }) })).toEqual([]);
  });

  it("exige une seule canonique, vers la page elle-même", () => {
    expect(codes({ html: page({ canonique: "" }) })).toEqual(["canonique"]);
    const ailleurs = `<link rel="canonical" href="${BASE}/fr/galerie/autre"/>`;
    expect(codes({ html: page({ canonique: ailleurs }) })).toEqual(["canonique"]);
    const juste = `<link href="${URL_FICHE}" rel="canonical">`;
    expect(codes({ html: page({ canonique: juste + ailleurs }) })).toEqual(["canonique"]);
    expect(codes({ html: page({ canonique: juste }) })).toEqual([]);
  });

  it("exige une image bien décrite, une licence entière et un fil d'Ariane", () => {
    const sans = (champ: string) => {
      const objet = image(URL_FICHE);
      delete objet[champ];
      return codes({ html: page({ graphe: [objet, FAQ_LD, FIL] }) });
    };
    expect(sans("creator")).toEqual(["image-object"]);
    expect(sans("acquireLicensePage")).toEqual(["licence"]);
    const reservee = image(URL_FICHE);
    delete reservee["license"];
    delete reservee["acquireLicensePage"];
    expect(codes({ html: page({ graphe: [reservee, FAQ_LD, FIL] }) })).toEqual([]);
    expect(codes({ html: page({ graphe: [image(URL_FICHE), FAQ_LD] }) })).toEqual(["fil-ariane"]);
  });

  it("refuse une image différente de celle du plan du site", () => {
    expect(codes({ imagesDuPlan: [URL_IMAGE] })).toEqual([]);
    expect(codes({ imagesDuPlan: [`${BASE}/images/ancienne.webp`] })).toEqual([
      "image-plan-du-site",
    ]);
  });

  it("refuse qu'un robot d'IA soit écarté, par la page ou par robots.txt", () => {
    expect(codes({ robotsEnTete: "GPTBot: noindex" })).toEqual(["robots-ia"]);
    expect(codes({ robotsEnTete: "noai, noimageai" })).toEqual(["robots-ia"]);
    const interdit = (texte: string) => codes({ robotsTxt: lireRobotsTxt(texte) });
    expect(interdit("User-agent: ClaudeBot\nDisallow: /fr/galerie/")).toEqual(["robots-ia"]);
    expect(interdit("User-agent: *\nDisallow: /images/")).toEqual(["robots-ia"]);
    expect(interdit("User-agent: Bytespider\nDisallow: /")).toEqual([]);
  });
});

describe("analyserPage (hub, vues et autres pages)", () => {
  it("n'exige ni FAQ ni image, mais des données structurées et la bonne canonique", () => {
    const url = `${BASE}/fr/galerie?module=ville&region=bretagne`;
    const canonique = `<link rel="canonical" href="${url.replace("&", "&amp;")}"/>`;
    const entree = { url, statut: 200, robotsEnTete: null };
    const html = page({ canonique, faq: "", graphe: [LOGO] });
    expect(analyserPage({ ...entree, html })).toEqual([]);
    const sansDonnees = html.replace(/<script[\s\S]*?<\/script>/g, "");
    expect(analyserPage({ ...entree, html: sansDonnees })).toMatchObject([{ code: "json-ld" }]);
  });
});

describe("robots.txt", () => {
  it("suit la liste des robots d'IA du site", () => {
    expect(ROBOTS_IA).toEqual([...AGENTS_IA_AUTORISES]);
  });

  it("applique le motif le plus long, et « Allow » à égalité", () => {
    const groupes = lireRobotsTxt(
      "# essai\nUser-agent: A\nUser-agent: B\nDisallow: /x\nAllow: /x/ok\n\nUser-agent: *\nDisallow: /*/telecharger$\nDisallow:\nDisallow: /egal\nAllow: /egal",
    );
    expect(robotAutorise(groupes, "a", "/x/1")).toBe(false);
    expect(robotAutorise(groupes, "B", "/x/ok")).toBe(true);
    expect(robotAutorise(groupes, "B", "/fr/telecharger")).toBe(true);
    expect(robotAutorise(groupes, "C", "/fr/telecharger")).toBe(false);
    expect(robotAutorise(groupes, "C", "/fr/telecharger/a")).toBe(true);
    expect(robotAutorise(groupes, "C", "/egal")).toBe(true);
  });

  it("le robots.txt du site laisse chaque robot d'IA lire une fiche et son image", () => {
    const regles = robots().rules as { userAgent: string | string[]; [c: string]: unknown }[];
    const texte = regles
      .map((regle) =>
        [
          ...[regle.userAgent].flat().map((a) => `User-Agent: ${a}`),
          ...[regle["allow"] ?? []].flat().map((m) => `Allow: ${m}`),
          ...[regle["disallow"] ?? []].flat().map((m) => `Disallow: ${m}`),
        ].join("\n"),
      )
      .join("\n\n");
    const groupes = lireRobotsTxt(texte);
    for (const robot of ROBOTS_IA) {
      expect(robotAutorise(groupes, robot, "/fr/galerie/schema-audit")).toBe(true);
      expect(robotAutorise(groupes, robot, "/images/schema.webp?v=abc")).toBe(true);
      expect(robotAutorise(groupes, robot, "/fr/galerie/schema-audit/telecharger")).toBe(false);
    }
    expect(robotAutorise(groupes, "Bytespider", "/fr/galerie")).toBe(false);
  });
});

describe("fichier de l'image", () => {
  const entree = { url: URL_IMAGE, statut: 200, type: "image/webp", octets: webp() };
  const attendu = { largeur: 1200, hauteur: 630 };
  const codesImage = (plus: Record<string, unknown>) =>
    analyserImage({ ...entree, attendu, ...plus }).map((p: { code: string }) => p.code);

  it("accepte une image entière aux dimensions déclarées", () => {
    expect(codesImage({})).toEqual([]);
  });

  it("refuse une image coupée, absente, d'un autre type ou aux mauvaises dimensions", () => {
    expect(codesImage({ octets: webp().subarray(0, 40) })).toEqual(["image-tronquee"]);
    expect(codesImage({ statut: 404 })).toEqual(["image-statut"]);
    expect(codesImage({ type: "text/html", octets: Buffer.from("<html>") })).toEqual([
      "image-type",
      "image-illisible",
    ]);
    expect(codesImage({ octets: webp(1200, 600) })).toEqual(["image-dimensions"]);
  });

  it("refuse une image interdite aux moteurs ou à un robot d'IA par son en-tête", () => {
    expect(codesImage({ robotsEnTete: "noindex" })).toEqual(["image-noindex"]);
    expect(codesImage({ robotsEnTete: "GPTBot: noai" })).toEqual(["image-noindex"]);
    expect(codesImage({ robotsEnTete: "max-image-preview:large" })).toEqual([]);
  });

  it.each(["webp", "png", "jpeg"] as const)(
    "lit un vrai fichier %s, entier ou coupé",
    async (f) => {
      const { default: sharp } = await import("sharp");
      const octets = await sharp({
        create: { width: 320, height: 200, channels: 3, background: "#b23f16" },
      })
        .toFormat(f)
        .toBuffer();
      expect(lireImage(octets)).toEqual({ format: f, complet: true, largeur: 320, hauteur: 200 });
      expect(lireImage(octets.subarray(0, octets.length - 20))).toMatchObject({ complet: false });
    },
  );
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

  it("reconnaît l'accueil et les vues de la galerie, et lit date et images", () => {
    expect(estDeLaGalerie(`${BASE}/fr/galerie`, BASE)).toBe(true);
    expect(estDeLaGalerie(`${BASE}/fr/galerie?module=ville`, BASE)).toBe(true);
    expect(estDeLaGalerie(`${BASE}/fr/galeries`, BASE)).toBe(false);
    const xml = `<urlset><url><loc>${BASE}/fr/galerie?a=1&amp;b=2</loc><lastmod>2026-12-22</lastmod>
<image:image><image:loc>${URL_IMAGE}?v=1&amp;w=2</image:loc></image:image></url></urlset>`;
    expect(extraireEntrees(xml)).toEqual([
      {
        loc: `${BASE}/fr/galerie?a=1&b=2`,
        lastmod: "2026-12-22",
        images: [`${URL_IMAGE}?v=1&w=2`],
      },
    ]);
  });
});

type Reponse = { statut?: number; corps: string | Buffer; type?: string };

function reseau(pages: Record<string, Reponse>) {
  return vi.fn(async (url: string, _init?: RequestInit) => {
    const p = pages[url];
    return new Response(p ? (p.corps as BodyInit) : "", {
      status: p ? (p.statut ?? 200) : 404,
      headers: { "content-type": p?.type ?? "text/html" },
    });
  });
}

const PLANS: Record<string, Reponse> = {
  [`${BASE}/robots.txt`]: { corps: "User-agent: *\nAllow: /\n" },
  [URL_IMAGE]: { corps: webp(), type: "image/webp" },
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
    expect(await lancer(fetch)).toMatchObject({
      code: 0,
      visitees: 1,
      images: 1,
      saines: [URL_FICHE],
      echecs: [],
      avertissements: [],
    });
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
        corps: `<urlset><url><loc>${URL_FICHE}</loc></url><url><loc>${autre}</loc></url></urlset>`,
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

  it("rend 1 si l'image de la fiche est coupée ou si robots.txt manque", async () => {
    const fiche = { [URL_FICHE]: { corps: page() } };
    const coupee = await lancer(
      reseau({
        ...PLANS,
        ...fiche,
        [URL_IMAGE]: { corps: webp().subarray(0, 40), type: "image/webp" },
      }),
    );
    expect(coupee).toMatchObject({ code: 1, saines: [] });
    expect(coupee.echecs[0].problemes).toMatchObject([{ code: "image-tronquee" }]);
    const { [`${BASE}/robots.txt`]: _absent, ...sansRobots } = PLANS;
    const bilan = await lancer(reseau({ ...sansRobots, ...fiche }));
    expect(bilan.echecs).toMatchObject([{ problemes: [{ code: "robots-txt" }] }]);
  });

  it("signale sans échouer un robot d'IA refusé par le pare-feu", async () => {
    const base = reseau({ ...PLANS, [URL_FICHE]: { corps: page() } });
    const fetch = vi.fn(async (url: string, init?: RequestInit) =>
      new Headers(init?.headers).get("user-agent")?.includes("GPTBot")
        ? new Response("", { status: 403 })
        : base(url),
    );
    const bilan = await lancer(fetch);
    expect(bilan.code).toBe(0);
    expect(bilan.avertissements).toMatchObject([
      { robot: "GPTBot", url: URL_FICHE, detail: "HTTP 403" },
      { robot: "GPTBot", url: URL_IMAGE, detail: "HTTP 403" },
    ]);
  });

  it("ne visite les pages hors galerie qu'avec la portée « tout »", async () => {
    const service = `${BASE}/fr/audit`;
    const pages = {
      ...PLANS,
      [`${BASE}/images.xml`]: {
        corps: `<urlset><url><loc>${URL_FICHE}</loc></url><url><loc>${service}</loc></url></urlset>`,
      },
      [URL_FICHE]: { corps: page() },
      [service]: { corps: page({ url: service, faq: "", graphe: [LOGO] }) },
    };
    expect((await lancer(reseau(pages))).saines).toEqual([URL_FICHE]);
    const tout = await controler({
      base: BASE,
      portee: "tout",
      delaiMs: 0,
      fetch: reseau(pages),
      journal: () => {},
    });
    expect(tout).toMatchObject({ code: 0, visitees: 2, images: 1 });
  });
});
