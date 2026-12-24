/**
 * K8 : `SITEMAP_LASTMOD_REEL_ENABLED` dans les plans du site. Éteint (ou en panne), chaque plan est
 * identique octet pour octet ; allumé, SEULES les dates changent.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resolveSitemap } from "next/dist/build/webpack/loaders/metadata/resolve-route-data";

const REELLE = "2026-12-15T02:14:07.123Z";
const m = vi.hoisted(() => ({ lire: vi.fn() }));

vi.mock("@/lib/prisma", () => {
  const trad = (slug: string) => [
    { slug, locale: "fr", updatedAt: new Date("2026-12-02T03:04:05.678Z") },
  ];
  const lignes: Record<string, unknown[]> = {
    article: [
      {
        slug: "actu-x",
        isNews: true,
        publishedAt: new Date("2026-12-01T00:00:00.000Z"),
        updatedAt: new Date("2026-12-02T00:00:00.000Z"),
        translations: trad("actu-x"),
      },
    ],
    jobOffer: [
      {
        slug: "offre-x",
        updatedAt: new Date("2026-12-01T01:02:03.004Z"),
        validThrough: null,
        status: "published",
        filledAt: null,
        indexationTier: "tier_1_indexable",
      },
    ],
    knowledgeEntry: [
      {
        id: "1",
        type: "tool_review",
        status: "published",
        publishedAt: new Date("2026-11-01T00:00:00.000Z"),
        updatedAt: new Date("2026-11-02T00:00:00.000Z"),
        translations: trad("fiche-x"),
      },
    ],
  };
  const modele = (nom: string) => ({
    findMany: async (args: unknown) =>
      nom === "seoPageEmpreinte" ? m.lire(args) : (lignes[nom] ?? []),
    findFirst: async () => null,
    findUnique: async () => null,
    count: async () => 0,
    groupBy: async () => [],
    aggregate: async () => ({}),
  });
  return { prisma: new Proxy({}, { get: (_cible, nom) => modele(String(nom)) }) };
});
vi.mock("@/lib/equipe/hubs-type-lecture", () => ({
  lireHubsIndexables: async () => [{ hubSlug: "hub-sans-date", derniereMaj: null }],
}));

import sitemap, { generateSitemaps } from "@/app/sitemap";
import { GET as blog } from "@/app/sitemap-blog.xml/route";
import { GET as carrieres } from "@/app/sitemap-carrieres.xml/route";
import { GET as index } from "@/app/sitemap-index.xml/route";
import { GET as knowledge } from "@/app/sitemap-knowledge.xml/route";
import { GET as evergreen } from "@/app/sitemap-news-evergreen.xml/route";

const ROUTES = { blog, carrieres, knowledge, evergreen } as const;
const texteRoute = async (nom: keyof typeof ROUTES) => (await ROUTES[nom]()).text();

/** Tous les plans, tels que servis. */
async function toutLire(): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const { id } of await generateSitemaps())
    out[id] = resolveSitemap(await sitemap({ id: Promise.resolve(id) }));
  for (const nom of Object.keys(ROUTES) as Array<keyof typeof ROUTES>)
    out[`route:${nom}`] = await texteRoute(nom);
  return out;
}
const sansDates = (xml: string) => xml.replace(/<lastmod>[^<]*<\/lastmod>\n?/g, "");
const dateDe = (xml: string, chemin: string) =>
  [...xml.matchAll(/<(url|sitemap)>[\s\S]*?<\/\1>/g)]
    .map((b) => b[0])
    .filter((b) => new RegExp(`<loc>https?://[^/<]+${chemin}</loc>`).test(b))
    .map((b) => /<lastmod>([^<]+)</.exec(b)?.[1])[0];

const allumer = () => vi.stubEnv("SITEMAP_LASTMOD_REEL_ENABLED", "true");
/** La table connaît toutes les pages demandées, à la même date. */
const tablePleine = (date = REELLE) =>
  m.lire.mockImplementation(async (a: { where: { chemin: { in: string[] } } }) =>
    a.where.chemin.in.map((chemin) => ({ chemin, modifieeLe: new Date(date) })),
  );

beforeEach(() => {
  m.lire.mockReset();
  tablePleine();
});
afterEach(() => vi.unstubAllEnvs());

describe("plans du site · dates réelles (K8)", { timeout: 60_000 }, () => {
  it("éteint : dates actuelles, la table n'est jamais lue ; en panne : octet pour octet pareil", async () => {
    const eteint = await toutLire();
    expect(m.lire).not.toHaveBeenCalled();
    expect(Object.values(eteint).join("")).not.toContain(REELLE);
    expect(dateDe(eteint["route:carrieres"]!, "/fr/carrieres/offre-x")).toBe(
      "2026-12-01T01:02:03.004Z",
    );
    expect(dateDe(eteint["route:evergreen"]!, "/fr/actualites/actu-x")).toBe(
      "2026-12-02T03:04:05.678Z",
    );
    expect(dateDe(eteint["route:knowledge"]!, "/fr/connaissances/fiche-x")).toBe(
      "2026-11-01T00:00:00.000Z",
    );

    allumer();
    const alerte = vi.spyOn(console, "error").mockImplementation(() => undefined);
    m.lire.mockRejectedValue(Object.assign(new Error("table absente"), { code: "P2021" }));
    expect(await toutLire()).toEqual(eteint);
    expect(m.lire).toHaveBeenCalled();
    alerte.mockRestore();
  });

  it("allumé : toutes les adresses portent la date réelle, et rien d'autre ne change", async () => {
    const eteint = await toutLire();
    allumer();
    const allume = await toutLire();
    for (const [nom, xml] of Object.entries(allume)) {
      expect(sansDates(xml), nom).toBe(sansDates(eteint[nom]!));
      const adresses = xml.match(/<url>/g)?.length ?? 0;
      expect(xml.split(`<lastmod>${REELLE}</lastmod>`).length - 1, nom).toBe(adresses);
    }
    expect(dateDe(allume["route:carrieres"]!, "/fr/carrieres")).toBe(REELLE);
  });

  it("une date future est refusée : plan identique à l'éteint", async () => {
    const eteint = await toutLire();
    allumer();
    tablePleine("2999-01-01T00:00:00.000Z");
    expect(await toutLire()).toEqual(eteint);
  });

  it("une page sans date aujourd'hui est datée", async () => {
    const lire = async () => resolveSitemap(await sitemap({ id: Promise.resolve("pages") }));
    const avant = await lire();
    expect(avant).toContain("/fr/equipe/hub-sans-date</loc>");
    expect(dateDe(avant, "/fr/equipe/hub-sans-date")).toBeUndefined();
    allumer();
    expect(dateDe(await lire(), "/fr/equipe/hub-sans-date")).toBe(REELLE);
  });

  it("l'index annonce la date que ses plans publient", async () => {
    allumer();
    const xml = await (await index()).text();
    for (const plan of ["/sitemap/help.xml", "/sitemap-carrieres.xml", "/sitemap-knowledge.xml"])
      expect(dateDe(xml, plan), plan).toBe(REELLE);
  });
});
