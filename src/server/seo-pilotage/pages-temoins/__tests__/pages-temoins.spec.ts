// @vitest-environment node
/**
 * G6 · Pages témoins comparées à chaque mise en ligne. Réserves de relecture couvertes :
 * page illisible ≠ régression ; illisibles en masse = pas de relevé ; 3 pages lentes pour de bon
 * ne figent jamais la référence.
 */
import { describe, expect, it, vi } from "vitest";

import { CADENCES_MS } from "../../battement/cadences";
import { TEMOINS } from "../../donnees-structurees/temoins";
import { PAGES_STRATEGIQUES } from "../../inspection/priorites";
import { CLE_RELEVE_TEMOINS, tachePagesTemoins, type ReleveTemoins } from "..";

const env = { SEO_PAGES_TEMOINS_ENABLED: "true" };
const BASE = "https://axion-ia.com";

const html = (o: { titre?: string; canon?: string; noindex?: boolean; type?: string } = {}) =>
  `<html><head><title>${o.titre ?? "T"}</title>${
    o.canon ? `<link rel="canonical" href="${o.canon}">` : ""
  }${o.noindex ? '<meta name="robots" content="noindex">' : ""}
  <script type="application/ld+json">{"@type":"${o.type ?? "BreadcrumbList"}"}</script></head><body></body></html>`;

type Page = { statut?: number; corps?: string; sha?: string } | "muette";

function monde() {
  const store = new Map<string, unknown>();
  const prisma = {
    contentGenConfig: {
      findUnique: vi.fn(async (a: { where: { key: string } }) =>
        store.has(a.where.key) ? { value: store.get(a.where.key) } : null,
      ),
      upsert: vi.fn(async (a: { where: { key: string }; create: { value: unknown } }) => {
        store.set(a.where.key, a.create.value);
      }),
    },
  };
  const etat = { sha: "aaaaaaa1", pages: new Map<string, Page>() };
  const fetchImpl = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    if (init?.method === "HEAD")
      return new Response(null, { headers: { "x-axion-build-sha": etat.sha } });
    if (url.pathname.endsWith(".xml")) {
      const loc =
        url.pathname === "/sitemap-index.xml"
          ? [`${BASE}/sitemaps/pages.xml`]
          : ["/fr/blog/un-article", "/fr/guides/un-guide", "/fr/equipe/x"].map((c) => BASE + c);
      return new Response(loc.map((l) => `<loc>${l}</loc>`).join(""));
    }
    const p = etat.pages.get(url.pathname) ?? {};
    if (p === "muette") throw new Error("delai");
    return new Response(p.corps ?? html(), {
      status: p.statut ?? 200,
      headers: { "x-axion-build-sha": p.sha ?? etat.sha },
    });
  });
  const alerter = vi.fn(async (_a: { titre: string; detail: string; cle: string }) => true);
  const lancer = () =>
    tachePagesTemoins({
      prisma: prisma as never,
      env,
      fetchImpl: fetchImpl as never,
      alerter,
      pause: async () => {},
    });
  const releve = () => store.get(CLE_RELEVE_TEMOINS) as ReleveTemoins | undefined;
  return { etat, fetchImpl, alerter, lancer, releve, prisma };
}

describe("pages témoins", () => {
  it("surveillée par le battement : un arrêt de la tâche se voit en deux heures", () => {
    expect(CADENCES_MS["pages-temoins"]).toBe(3_600_000);
  });

  it("éteinte : aucune requête, aucune lecture", async () => {
    const m = monde();
    const r = await tachePagesTemoins({
      prisma: m.prisma as never,
      env: { SEO_PAGES_TEMOINS_ENABLED: "1" },
      fetchImpl: m.fetchImpl as never,
    });
    expect(r).toEqual({ issue: "saute", motif: "pages_temoins_eteintes" });
    expect(m.fetchImpl).not.toHaveBeenCalled();
    expect(m.prisma.contentGenConfig.findUnique).not.toHaveBeenCalled();
  });

  it("amorçage sur les témoins existants, puis même version : une seule requête", async () => {
    const m = monde();
    expect(await m.lancer()).toMatchObject({ issue: "fait", amorcage: true, regressions: 0 });
    const chemins = Object.keys(m.releve()!.pages);
    for (const t of TEMOINS) if (t.chemin) expect(chemins).toContain(t.chemin);
    for (const c of PAGES_STRATEGIQUES) expect(chemins).toContain(c);
    expect(chemins).toContain("/fr/blog/un-article");
    m.fetchImpl.mockClear();
    expect(await m.lancer()).toEqual({ issue: "saute", motif: "meme_version" });
    expect(m.fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("une page témoin qui casse après la mise en ligne : alerte, avec chemin et genre", async () => {
    const m = monde();
    m.etat.pages.set("/fr/tarifs", { corps: html({ canon: `${BASE}/fr/tarifs` }) });
    await m.lancer();
    m.etat.sha = "bbbbbbb2";
    m.etat.pages.set("/fr/tarifs", { corps: html({ noindex: true, type: "Thing" }) });
    expect(await m.lancer()).toMatchObject({ regressions: 1, alerte: true });
    expect(m.alerter.mock.calls[0]![0].detail).toContain("/fr/tarifs (robots)");
    expect(m.releve()!.dernier!.comparaison.parGenre).toMatchObject({
      robots: 1,
      canonique: 1,
      jsonld: 1,
    });
  });

  it("un titre retouché n'est pas une régression ; un 503 passager non plus (seconde lecture)", async () => {
    const m = monde();
    await m.lancer();
    m.etat.sha = "bbbbbbb2";
    m.etat.pages.set("/fr/faq", { corps: html({ titre: "Autre" }) });
    let n = 0;
    const normal = m.fetchImpl.getMockImplementation()!;
    m.fetchImpl.mockImplementation(async (u, i) =>
      String(u).endsWith("/fr/tarifs") && n++ === 0
        ? new Response("", { status: 503 })
        : normal(u, i),
    );
    expect(await m.lancer()).toMatchObject({ regressions: 0, alerte: false });
    expect(m.alerter).not.toHaveBeenCalled();
  });

  it("illisibles sous le seuil : ni régression ni alerte, la référence précédente est gardée", async () => {
    const m = monde();
    await m.lancer();
    m.etat.sha = "bbbbbbb2";
    for (const c of ["/fr/tarifs", "/fr/faq"]) m.etat.pages.set(c, "muette");
    expect(await m.lancer()).toMatchObject({ issue: "fait", regressions: 0, alerte: false });
    expect(m.releve()!.pages["/fr/tarifs"]!.s).toBe(200);
    expect(m.alerter).not.toHaveBeenCalled();
  });

  it("pages lentes pour de bon : deux nouveaux essais, puis relevé écrit ; une régression ailleurs est alertée", async () => {
    const m = monde();
    await m.lancer();
    m.etat.sha = "bbbbbbb2";
    for (const c of PAGES_STRATEGIQUES.slice(1, 9)) m.etat.pages.set(c, "muette");
    m.etat.pages.set("/fr/tarifs", { statut: 404, corps: "" });
    expect(await m.lancer()).toEqual({ issue: "saute", motif: "pages_illisibles_en_masse" });
    expect(await m.lancer()).toEqual({ issue: "saute", motif: "pages_illisibles_en_masse" });
    expect(m.releve()!.sha).toBe("aaaaaaa1");
    expect(await m.lancer()).toMatchObject({ issue: "fait", regressions: 1, alerte: true });
    expect(m.releve()!.sha).toBe("bbbbbbb2");
  });

  it("page encore servie dans l'ancienne version (cache, bascule) : relevé remis, puis la régression est vue", async () => {
    const m = monde();
    await m.lancer();
    m.etat.sha = "bbbbbbb2";
    m.etat.pages.set("/fr/tarifs", { sha: "aaaaaaa1" });
    expect(await m.lancer()).toEqual({ issue: "saute", motif: "bascule_en_cours" });
    expect(m.releve()!.sha).toBe("aaaaaaa1");
    expect(m.alerter).not.toHaveBeenCalled();
    m.etat.pages.set("/fr/tarifs", { corps: html({ noindex: true }) });
    expect(await m.lancer()).toMatchObject({ issue: "fait", regressions: 1, alerte: true });
  });

  it("page restée dans l'ancienne version après 3 passages : relevé écrit, sa référence est gardée", async () => {
    const m = monde();
    await m.lancer();
    m.etat.sha = "bbbbbbb2";
    m.etat.pages.set("/fr/tarifs", { sha: "aaaaaaa1", corps: html({ noindex: true }) });
    await m.lancer();
    await m.lancer();
    expect(await m.lancer()).toMatchObject({ issue: "fait", regressions: 0 });
    expect(m.releve()!.sha).toBe("bbbbbbb2");
    expect(m.releve()!.pages["/fr/tarifs"]!.n).toBe(false);
    expect(m.alerter).not.toHaveBeenCalled();
  });

  it("version illisible : ni relevé ni alerte", async () => {
    const m = monde();
    m.etat.sha = "pas-un-sha";
    expect(await m.lancer()).toEqual({ issue: "saute", motif: "sha_illisible" });
    expect(m.releve()).toBeUndefined();
  });
});
