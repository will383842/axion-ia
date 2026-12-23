// @vitest-environment node
/** Le contrôle en ligne face à un faux site : page saine, chaque panne, et ce qu'il ne doit pas laisser passer. */
import { describe, expect, it } from "vitest";

import {
  MENTIONS,
  MOTIF_404,
  confirmerDefauts,
  controlerEnLigne,
  pagesOuvertesEn404,
  type EntreeControle,
  type PageOuverte,
  type TypePage,
} from "../controle-en-ligne";

const BASE = "https://exemple.test";
const CAS = "/fr/cas-concrets/un-cas";
const CAS_2 = "/fr/cas-concrets/autre-cas";
const SITUATION = "/fr/cas-concrets/situations/une-situation";
const FERMEE = "/fr/cas-concrets/pas-encore";
const PLAN = "/sitemap-cas-concrets.xml";
const HUB = "/fr/cas-concrets";
const PAGE_2 = "/fr/cas-concrets/liste/page-2";

const OUVERTES: PageOuverte[] = [
  { url: CAS, vague: "vague-2", type: "cas" },
  { url: CAS_2, vague: "vague-10", type: "cas" },
  { url: SITUATION, vague: "vague-1", type: "situation" },
];

const jsonLd = (u: string, type: TypePage) =>
  `<script type="application/ld+json">${JSON.stringify({
    "@graph": [
      {
        "@type": type === "cas" ? "WebPage" : "CollectionPage",
        "@id": `${BASE}${u}#${type === "cas" ? "webpage" : "collectionpage"}`,
      },
    ],
  })}</script>`;

/** Le balisage minimal d'une page saine, tel que les composants le produisent (entités comprises). */
const page = (u: string, type: TypePage = "cas") =>
  `<!DOCTYPE html><html><head><link rel="canonical" href="${BASE}${u}"/></head><body>` +
  `${jsonLd(u, type)}<h1 id="hero-heading">Titre</h1><p>${MENTIONS[type].replace("'", "&#x27;")}.</p>` +
  `<script>self.__next_f.push(["<h1 >noindex"])</script></body></html>`;

interface Reponse {
  code?: number;
  corps?: string;
  entetes?: Record<string, string>;
}

const site = (): Record<string, Reponse> => ({
  [PLAN]: {
    corps: `<urlset>${[CAS, CAS_2, SITUATION].map((u) => `<url><loc>${BASE}${u}</loc></url>`).join("")}</urlset>`,
  },
  [HUB]: {
    corps: `<a href="${CAS}">a</a><a href="${SITUATION}">s</a><a href="${PAGE_2}">2</a>`,
  },
  [PAGE_2]: { corps: `<a href="${CAS_2}">b</a><a href="${HUB}">1</a>` },
  [CAS]: { corps: page(CAS) },
  [CAS_2]: { corps: page(CAS_2) },
  [SITUATION]: { corps: page(SITUATION, "situation") },
  [FERMEE]: { code: 404 },
});

async function controler(pages = site(), plus: Partial<EntreeControle> = {}) {
  let t = Date.UTC(2027, 0, 5, 7, 30);
  let enCours = 0;
  let maximum = 0;
  const appels: RequestInit[] = [];
  const faux = (async (adresse: string | URL | Request, init?: RequestInit) => {
    appels.push(init ?? {});
    maximum = Math.max(maximum, ++enCours);
    await new Promise((r) => setTimeout(r, 1));
    enCours--;
    const r = pages[new URL(String(adresse)).pathname] ?? { code: 404 };
    return new Response(r.corps ?? "", {
      status: r.code ?? 200,
      headers: { "x-axion-build-sha": "abc", ...r.entetes },
    });
  }) as typeof fetch;
  const resultat = await controlerEnLigne({
    base: BASE,
    ouvertes: OUVERTES,
    fermees: [FERMEE],
    fetch: faux,
    maintenant: () => new Date((t += 1000)),
    ...plus,
  });
  return { resultat, appels, maximum };
}

const motifsDe = async (pages: Record<string, Reponse>, u: string) =>
  (await controler(pages)).resultat.defauts.filter((d) => d.url === u).map((d) => d.motif);

const avec = (u: string, r: Reponse) => ({ ...site(), [u]: r });
const abimee = (de: string | RegExp, vers: string) =>
  avec(CAS, { corps: page(CAS).replace(de, vers) });

describe("page saine", () => {
  it("tout est vert, avec la version, la dernière vague et le nombre de pages lues", async () => {
    const { resultat, appels, maximum } = await controler();
    expect(resultat).toEqual({
      debut: "2027-01-05T07:30:01.000Z",
      fin: "2027-01-05T07:30:02.000Z",
      sha: "abc",
      vert: true,
      derniereVague: "vague-10",
      pages: 3,
      defauts: [],
    });
    expect(appels.every((a) => a.redirect === "manual" && a.signal)).toBe(true);
    expect(maximum).toBeLessThanOrEqual(4);
  });

  it("une canonique écrite sur une autre origine que celle interrogée (répétition locale)", async () => {
    const { resultat } = await controler(site(), {
      base: "http://127.0.0.1:3000",
      baseCanonique: BASE,
    });
    expect(resultat.defauts).toEqual([]);
  });
});

describe("chaque panne est rouge", () => {
  it.each([
    ["404", { code: 404 }, MOTIF_404],
    ["500", { code: 500 }, "répond 500 au lieu de 200"],
    ["redirection", { code: 308, entetes: { location: HUB } }, `redirection (308) vers ${HUB}`],
  ])("%s", async (_nom, reponse, motif) => {
    const { resultat } = await controler(avec(CAS, reponse));
    expect(resultat.vert).toBe(false);
    expect(resultat.pages).toBe(2);
    expect(resultat.defauts).toEqual([{ url: CAS, motif }]);
  });

  it("délai dépassé", async () => {
    const lent = ((adresse: string, init: RequestInit) =>
      new Promise((ok, ko) => {
        if (new URL(adresse).pathname !== CAS)
          return ok(
            new Response(site()[new URL(adresse).pathname]?.corps ?? "", {
              status: site()[new URL(adresse).pathname]?.code ?? 200,
            }),
          );
        init.signal!.addEventListener("abort", () => ko(init.signal!.reason));
      })) as unknown as typeof fetch;
    const { resultat } = await controler(site(), { fetch: lent, delaiMs: 20 });
    expect(resultat.defauts).toEqual([{ url: CAS, motif: "pas de réponse en 0 s" }]);
  });

  it.each([
    [
      "noindex dans la page",
      abimee("<head>", '<head><meta content="noindex, follow" name="robots"/>'),
    ],
    [
      "noindex dans l'en-tête",
      avec(CAS, { corps: page(CAS), entetes: { "x-robots-tag": "noindex" } }),
    ],
  ])("%s", async (_nom, pages) => {
    expect(await motifsDe(pages, CAS)).toEqual(["interdite aux moteurs de recherche (noindex)"]);
  });

  it.each([
    ["deux h1", abimee("</h1>", "</h1><h1>Encore</h1>"), "2 titres principaux (h1) au lieu d'un"],
    ["aucun h1", abimee(/<h1[^>]*>Titre<\/h1>/, ""), "aucun titre principal (h1)"],
    [
      "canonique fausse",
      abimee(`href="${BASE}${CAS}"`, `href="${BASE}/fr"`),
      `adresse canonique fausse : ${BASE}/fr`,
    ],
    ["canonique absente", abimee(/<link[^>]*>/, ""), "adresse canonique absente"],
    ["JSON-LD illisible", abimee('{"@graph"', '{"@graph'), "donnée structurée (JSON-LD) illisible"],
    [
      "JSON-LD du gabarit général seul",
      abimee("#webpage", "#organization"),
      "donnée structurée (JSON-LD) de la page absente",
    ],
    [
      "aucun JSON-LD",
      abimee(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, ""),
      "aucune donnée structurée (JSON-LD)",
    ],
    [
      "mention absente (seulement dans un script)",
      abimee(/<p>Exemple[\s\S]*?<\/p>/, `<script>"${MENTIONS.cas}"</script>`),
      `mention « ${MENTIONS.cas} » absente`,
    ],
  ])("%s", async (_nom, pages, motif) => {
    expect(await motifsDe(pages, CAS)).toEqual([motif]);
  });

  it("absente du plan du site", async () => {
    const pages = avec(PLAN, {
      corps: site()[PLAN]!.corps!.replace(`<loc>${BASE}${CAS}</loc>`, ""),
    });
    expect(await motifsDe(pages, CAS)).toEqual(["absente du plan du site"]);
  });

  it("aucun lien depuis le hub ni ses listes", async () => {
    const pages = avec(PAGE_2, { corps: "" });
    expect(await motifsDe(pages, CAS_2)).toEqual(["aucun lien depuis le hub ou ses listes"]);
  });

  it("plan ou hub en panne : signalé une fois, sans accuser chaque page", async () => {
    const { resultat } = await controler({
      ...site(),
      [PLAN]: { code: 503 },
      [HUB]: { code: 500 },
    });
    expect(resultat.defauts).toEqual([
      { url: PLAN, motif: "plan du site : répond 503 au lieu de 200" },
      { url: HUB, motif: "hub : répond 500 au lieu de 200" },
    ]);
  });

  it("page fermée qui répond 200, au plan et liée", async () => {
    const pages = {
      ...site(),
      [FERMEE]: { corps: page(FERMEE) },
      [PLAN]: { corps: `${site()[PLAN]!.corps}<loc>${BASE}${FERMEE}</loc>` },
      [PAGE_2]: { corps: `${site()[PAGE_2]!.corps}<a href="${FERMEE}">x</a>` },
    };
    expect(await motifsDe(pages, FERMEE)).toEqual([
      "page fermée : répond 200 au lieu de 404",
      "page fermée présente dans le plan du site",
      "page fermée liée depuis le hub ou ses listes",
    ]);
  });

  it("zéro page lue", async () => {
    const { resultat } = await controler(site(), { ouvertes: [] });
    expect(resultat).toMatchObject({ vert: false, pages: 0, derniereVague: "aucune" });
    expect(resultat.defauts).toEqual([{ url: BASE, motif: "aucune page ouverte lue" }]);
  });

  it("site injoignable : rouge, jamais une erreur levée", async () => {
    const panne = (async () => {
      throw new TypeError("fetch failed");
    }) as unknown as typeof fetch;
    const { resultat } = await controler(site(), { fetch: panne });
    expect(resultat.vert).toBe(false);
    // Une chaîne, jamais null : sinon ce rouge serait refusé à l'écriture et l'ancien vert resterait valable.
    expect(resultat.sha).toBe("inconnue");
    expect(resultat.defauts).toContainEqual({ url: BASE, motif: "aucune page ouverte lue" });
  });

  it("50 défauts au plus", async () => {
    const ouvertes = Array.from({ length: 80 }, (_, i) => ({
      url: `${HUB}/absent-${i}`,
      vague: "vague-1",
      type: "cas" as const,
    }));
    const { resultat } = await controler(site(), { ouvertes });
    expect(resultat.defauts).toHaveLength(50);
  });

  it("une page fermée qui répond n'est jamais cachée par la limite de 50", async () => {
    const ouvertes = Array.from({ length: 80 }, (_, i) => ({
      url: `${HUB}/absent-${i}`,
      vague: "vague-1",
      type: "cas" as const,
    }));
    const { resultat } = await controler(
      { ...site(), [FERMEE]: { corps: page(FERMEE) } },
      { ouvertes },
    );
    expect(resultat.defauts).toContainEqual({
      url: FERMEE,
      motif: "page fermée : répond 200 au lieu de 404",
    });
  });

  it("trop de pages de liste : rouge, dit une seule fois", async () => {
    const pages = site();
    pages[HUB] = {
      corps:
        pages[HUB]!.corps +
        Array.from({ length: 120 }, (_, i) => `<a href="${HUB}/liste/page-${i + 3}">p</a>`).join(
          "",
        ),
    };
    for (let i = 0; i < 120; i++) pages[`${HUB}/liste/page-${i + 3}`] = { corps: "" };
    const { resultat } = await controler(pages);
    expect(resultat.defauts).toEqual([
      { url: HUB, motif: "trop de pages de liste : liens non vérifiés" },
    ]);
  });
});

describe("version du site changée pendant le contrôle", () => {
  it("résultat annulé : ni vert, ni version, ni accusation des pages", async () => {
    const { resultat } = await controler(
      avec(CAS, { code: 500, entetes: { "x-axion-build-sha": "def" } }),
    );
    expect(resultat).toMatchObject({ vert: false, sha: null, annule: true });
    expect(resultat.defauts).toEqual([
      { url: BASE, motif: "version du site changée pendant le contrôle : résultat annulé" },
    ]);
    expect(confirmerDefauts({ [CAS]: 2 }, resultat)).toEqual({
      compteurs: { [CAS]: 2 },
      confirmes: [],
    });
  });
});

describe("confirmation et réconciliation", () => {
  it("un défaut n'est retenu qu'au troisième passage consécutif, et un passage sain remet à zéro", async () => {
    const rouge = (await controler(avec(CAS, { code: 404 }))).resultat;
    const vert = (await controler()).resultat;
    const un = confirmerDefauts({}, rouge);
    const deux = confirmerDefauts(un.compteurs, rouge);
    const trois = confirmerDefauts(deux.compteurs, rouge);
    expect([un.confirmes, deux.confirmes]).toEqual([[], []]);
    expect(trois.confirmes).toEqual([{ url: CAS, motif: MOTIF_404 }]);
    expect(confirmerDefauts(deux.compteurs, vert).compteurs).toEqual({});
    expect(pagesOuvertesEn404(rouge)).toEqual([CAS]);
    expect(pagesOuvertesEn404(vert)).toEqual([]);
  });
});
