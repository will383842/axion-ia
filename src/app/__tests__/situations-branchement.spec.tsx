/**
 * Pages de SITUATION reliées au reste du site : hub des cas concrets, page de cas, plan du site, index des plans,
 * `/llms.txt`, `/llms-full.txt`. Éteintes, rien n'apparaît ; allumées, les liens mènent aux adresses que la route construit.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ href, children, prefetch: _p, ...reste }: Record<string, unknown>) => (
    <a href={String(href)} {...reste}>
      {children as React.ReactNode}
    </a>
  ),
}));
const h = vi.hoisted(() => ({ situations: false, publies: [] as ReadonlyArray<unknown> }));
vi.mock("@/lib/cas-concrets/situations-config", async (original) => ({
  ...(await original<object>()),
  get SITUATIONS_ALLUMEES() {
    return h.situations;
  },
}));
vi.mock("@/lib/cas-concrets/cle", () => ({ casConcretsAllumes: () => true }));
// L'état effectif (base) : la publication étant simulée, seul l'interrupteur compte.
const ETAT = vi.hoisted(() => ({ allume: true, vagues: [] }));
vi.mock("@/lib/cas-concrets/etat-effectif", () => ({
  etatEffectif: async () => ETAT,
  etatEffectifOuPlancher: async () => ETAT,
}));
vi.mock("@/lib/cas-concrets/publication", () => ({
  casPublies: () => h.publies,
  datesDuCas: () => ({ publication: "2027-01-12", modification: "2027-01-12" }),
  // Plus ancienne que les situations : la date de l'index doit alors venir d'elles.
  dateDernierePublication: () => "2026-01-05",
}));
// Ce que l'index des plans et llms.txt lisent ailleurs : vide.
vi.mock("@/app/sitemap", () => ({
  default: async () => [],
  generateSitemaps: async () => [],
  buildExcludeSlugsByType: () => ({}),
  editorialLastmodForSitemapId: () => new Date("2026-06-08T00:00:00Z"),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    article: { findFirst: async () => null },
    knowledgeEntry: { findFirst: async () => null },
  },
}));
vi.mock("@/server/exporters/knowledge-sitemap", () => ({
  listKnowledgeSitemapEntries: async () => [],
}));
vi.mock("@/app/sitemap-news.xml/route", () => ({ listRecentNewsEntries: async () => [] }));
vi.mock("@/app/sitemap-news-evergreen.xml/route", () => ({
  listEvergreenNewsEntries: async () => [],
}));
vi.mock("@/server/reviews/presence", () => ({ avisPublies: async () => false }));
vi.mock("@/server/videos/lecture", () => ({ videosPubliees: async () => [] }));
vi.mock("@/app/_llms/blog", async (original) => ({
  ...(await original<object>()),
  articlesBlogPourLlms: async () => [],
  actualitesPourLlms: async () => [],
}));
vi.mock("@/app/_llms/infographies", async (original) => ({
  ...(await original<object>()),
  pagesAvecInfographiesPourLlms: async () => [],
}));
vi.mock("@/app/_llms/collaborateurs", async (original) => ({
  ...(await original<object>()),
  collaborateursPourLlms: async () => [],
  hubsTypePourLlms: async () => [],
}));

import { donneesHub, donneesPageCas } from "@/app/[locale]/cas-concrets/_v2027/donnees";
import { HubCasConcrets } from "@/app/[locale]/cas-concrets/_v2027/Hub";
import { PageCas } from "@/app/[locale]/cas-concrets/_v2027/PageCas";
import { propreLlms } from "@/app/_llms/faits-communs";
import { construireLlmsTxt } from "@/app/_llms/llms-txt-court";
import { GET as llmsLong } from "@/app/llms-full.txt/route";
import { GET as planDesCas } from "@/app/sitemap-cas-concrets.xml/route";
import { GET as indexDesPlans } from "@/app/sitemap-index.xml/route";
import { tousLesCas } from "@/lib/cas-concrets/chargeur";
import { idsDesCas, insecables } from "@/lib/cas-concrets/situations";
import { toutesLesSituations } from "@/lib/cas-concrets/situations-chargeur";
import { planSituations, situationsOuvertes } from "@/lib/cas-concrets/situations-publication";
import { urlSituation } from "@/lib/cas-concrets/situations-seo";
import { GAINS } from "@/lib/cas-concrets/types";

beforeEach(() => {
  h.situations = false;
  h.publies = tousLesCas();
});

const ADRESSE = /\/fr\/cas-concrets\/situations\/([a-z0-9-]+)/g;
const adresses = (texte: string) => [...texte.matchAll(ADRESSE)].map((m) => m[1]!);
const connues = () => toutesLesSituations().map((s) => s.slug);

const hub = (filtres = {}) =>
  renderToStaticMarkup(<HubCasConcrets {...donneesHub(filtres, 1, ETAT)!} />);
const pageCas = (id: string) =>
  renderToStaticMarkup(
    <PageCas
      {...donneesPageCas(
        tousLesCas().find((c) => c.id === id)!,
        ETAT,
      )}
    />,
  );

/** Un cas cité par une situation, pour chacun des cinq gabarits (un par gain). */
const CITES = GAINS.map((g) =>
  tousLesCas().find(
    (c) => c.gain_principal === g && toutesLesSituations().some((s) => idsDesCas(s).includes(c.id)),
  )!,
);
const JAMAIS_CITE = tousLesCas().find(
  (c) => !toutesLesSituations().some((s) => idsDesCas(s).includes(c.id)),
)!;

describe("hub des cas concrets", () => {
  it("éteint : ni bloc ni lien", () => {
    const html = hub();
    expect(html.replace(/<\/?em[^>]*>/g, "")).not.toContain("Partir de votre situation");
    expect(adresses(html)).toEqual([]);
  });

  it("allumé : toutes les situations ouvertes, une fois chacune, six visibles et les autres repliées", () => {
    h.situations = true;
    const html = hub();
    // Le dernier mot du titre porte l’accent (`<em>`) : la phrase est lue sans les balises.
    expect(html.replace(/<\/?em[^>]*>/g, "")).toContain("Partir de votre situation");
    const liens = adresses(html);
    expect([...liens].sort()).toEqual(
      situationsOuvertes()
        .map((s) => s.slug)
        .sort(),
    );
    expect(adresses(html.split('<details class="ch-situations-autres">')[0]!)).toHaveLength(6);
    for (const slug of liens) {
      const s = situationsOuvertes().find((x) => x.slug === slug)!;
      expect(s, slug).toBeDefined();
      expect(html.replace(/&#x27;/g, "'")).toContain(`>${insecables(s.titre_question)}</a>`);
    }
  });

  it("allumé, vue filtrée : pas de bloc", () => {
    h.situations = true;
    expect(adresses(hub({ gain: "marges" }))).toEqual([]);
  });
});

describe("page de cas", () => {
  it.each(CITES.map((c) => [c.gain_principal, c.id] as const))(
    "gain %s : éteint sans lien, allumé un seul lien vers une situation qui cite le cas",
    (_gain, id) => {
      expect(adresses(pageCas(id))).toEqual([]);
      h.situations = true;
      const liens = adresses(pageCas(id));
      expect(liens).toHaveLength(1);
      const s = situationsOuvertes().find((x) => x.slug === liens[0])!;
      expect(idsDesCas(s)).toContain(id);
    },
  );

  it("allumé, cas qu'aucune situation ne cite : pas de lien", () => {
    h.situations = true;
    expect(adresses(pageCas(JAMAIS_CITE.id))).toEqual([]);
  });
});

describe("plans du site", () => {
  const lastmodIndex = async () =>
    (await (await indexDesPlans()).text()).match(
      /sitemap-cas-concrets\.xml<\/loc>\s*<lastmod>([^<]+)</,
    )?.[1];

  it("éteint : aucune situation au plan, date de la dernière vague à l'index", async () => {
    expect(adresses(await (await planDesCas()).text())).toEqual([]);
    expect(await lastmodIndex()).toBe("2026-01-05T00:00:00.000Z");
  });

  it("allumé : chaque situation ouverte au plan, et l'index prend la date la plus récente", async () => {
    h.situations = true;
    const xml = await (await planDesCas()).text();
    expect(adresses(xml).length).toBeGreaterThan(0);
    for (const s of situationsOuvertes())
      expect(xml).toContain(`<loc>${urlSituation(s.slug)}</loc>`);
    for (const slug of adresses(xml)) expect(connues()).toContain(slug);
    const attendue = planSituations()
      .map((e) => e.lastmod)
      .sort()
      .at(-1)!;
    expect(await lastmodIndex()).toBe(new Date(attendue).toISOString());
  });
});

describe("/llms.txt et /llms-full.txt", () => {
  const court = async () => (await construireLlmsTxt()).texte;
  const long = async () => (await llmsLong()).text();
  const TITRE = "## Partir de votre situation";
  const ligneHub = (t: string) => t.split("\n").find((l) => l.startsWith("- [Cas concrets]"))!;

  it("éteint : ni section, ni adresse, ni compte", async () => {
    for (const texte of [await court(), await long()]) {
      expect(texte).not.toContain(TITRE);
      expect(adresses(texte)).toEqual([]);
    }
    expect(ligneHub(await court())).not.toContain("situation de dirigeant");
  }, 60_000);

  it("allumé, fichier court : le nombre exact sur la ligne du hub, sans la liste", async () => {
    const eteint = await court();
    h.situations = true;
    const texte = await court();
    expect(ligneHub(texte)).toContain(
      `${situationsOuvertes().length} pages partent d'une situation de dirigeant.`,
    );
    expect(texte).not.toContain(TITRE);
    expect(adresses(texte)).toEqual([]);
    // Fichier plafonné (llms-cible.spec.ts) : l'allumage n'ajoute qu'une courte phrase.
    expect(texte.length - eteint.length).toBeLessThan(80);
  }, 60_000);

  it("allumé, fichier long : une section, une ligne par situation dont le titre convient à ce canal", async () => {
    h.situations = true;
    const texte = await long();
    expect(texte.match(/^## Partir de votre situation$/gm)).toHaveLength(1);
    const attendues = situationsOuvertes().filter((s) => propreLlms(s.titre_question));
    expect(attendues.length).toBeGreaterThan(30);
    expect(adresses(texte)).toEqual(attendues.map((s) => s.slug));
  }, 60_000);
});
