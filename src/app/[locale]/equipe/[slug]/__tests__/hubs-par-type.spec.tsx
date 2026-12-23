/**
 * F2 (lot L4) : la route `/fr/equipe/[slug]` sert le HUB d'un type avant toute fiche ; seuil de 2 ;
 * ancienne adresse → 301 ; interrupteur éteint (lecteur `null`) → la résolution d'avant, inchangée.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { composerHubType } from "@/lib/equipe/hub-type";
import { SITE_URL } from "@/lib/seo";
import { indexable, TYPE_APPORTEUR } from "@/lib/equipe/__fixtures__/hub-type";

const m = vi.hoisted(() => ({
  hub: vi.fn(),
  fiche: vi.fn(),
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  }),
}));
vi.mock("@/lib/equipe/hubs-type-lecture", () => ({
  resoudreHubType: m.hub,
  hubDuMembre: vi.fn(async () => null),
}));
vi.mock("@/lib/equipe/collaborateurs", () => ({
  resoudreFicheEquipe: m.fiche,
  lireReperesFiche: vi.fn(async () => null),
}));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { miniFicheCarte: "equipe.mini_fiche_carte" },
  interrupteurEquipeActif: vi.fn(async () => false),
}));
vi.mock("next-intl", () => ({
  hasLocale: (locales: readonly string[], l: string) => locales.includes(l),
}));
vi.mock("next-intl/server", () => ({ setRequestLocale: vi.fn() }));
vi.mock("@/i18n/routing", () => ({ routing: { locales: ["fr", "en"], pathnames: {} } }));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: unknown; children?: React.ReactNode }) => (
    <a href={typeof href === "string" ? href : "/"}>{children}</a>
  ),
}));
vi.mock("@/components/nav/Breadcrumbs", () => ({ Breadcrumbs: () => null }));
vi.mock("@/components/marketing/JsonLdGraph", () => ({
  JsonLdGraph: ({ schemas }: { schemas: unknown }) => (
    <script type="application/ld+json" data-graphe={JSON.stringify(schemas)} />
  ),
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  permanentRedirect: m.redirect,
  redirect: m.redirect,
}));
vi.mock("@/lib/equipe/repli-fiche", () => ({
  allerAuRepli: async () => m.redirect("/fr/contact?depuis=relais-equipe#formulaire"),
  apporteurDeLaFiche: vi.fn(async () => null),
  ficheApporteurSollicitable: vi.fn(async () => true),
  ficheEnPause: vi.fn(async () => false),
}));
vi.mock("@/lib/seo", async (orig) => ({
  ...(await orig<typeof import("@/lib/seo")>()),
  buildProductMetadata: vi.fn(async (o: { path: string }) => ({
    alternates: { canonical: `https://axion-ia.com/fr${o.path}` },
    robots: { index: true, follow: true },
  })),
}));

import Page, { generateMetadata } from "../page";

const params = (slug: string) => Promise.resolve({ locale: "fr", slug });
const DEUX = [indexable({ slug: "camille-lyon" }), indexable({ slug: "thomas-nantes" })];
const hubDe = (membres: typeof DEUX) => ({
  type: "hub" as const,
  hub: composerHubType(TYPE_APPORTEUR, membres),
});

beforeEach(() => {
  vi.clearAllMocks();
  m.hub.mockResolvedValue(null);
  m.fiche.mockResolvedValue(null);
});

describe("métadonnées d'un hub par type", () => {
  it("2 fiches : indexable, canonical sur lui-même, marque non doublée", async () => {
    m.hub.mockResolvedValue(hubDe(DEUX));
    const meta = await generateMetadata({ params: params("mise-en-relation") });
    expect(meta.robots).toEqual({ index: true, follow: true });
    expect(meta.alternates?.canonical).toBe("https://axion-ia.com/fr/equipe/mise-en-relation");
    expect(meta.title).toEqual({ absolute: TYPE_APPORTEUR.titreHub });
  });

  it("1 fiche : noindex, follow", async () => {
    m.hub.mockResolvedValue(hubDe([DEUX[0]!]));
    const meta = await generateMetadata({ params: params("mise-en-relation") });
    expect(meta.robots).toEqual({ index: false, follow: true });
  });
});

describe("page d'un hub par type", () => {
  it("hub servi AVANT toute fiche (un auteur homonyme n'est pas lu)", async () => {
    m.hub.mockResolvedValue(hubDe(DEUX));
    m.fiche.mockResolvedValue({ type: "auteur", profil: { slug: "mise-en-relation" } });
    const html = renderToStaticMarkup(await Page({ params: params("mise-en-relation") }));
    expect(m.fiche).not.toHaveBeenCalled();
    expect(html).toContain(TYPE_APPORTEUR.titreHub);
    expect(html).toContain('href="/fr/equipe/camille-lyon"');
    expect(html).toContain('href="/fr/equipe/thomas-nantes"');
  });

  it("JSON-LD : CollectionPage + ItemList des fiches visibles + BreadcrumbList + FAQPage", async () => {
    m.hub.mockResolvedValue(hubDe(DEUX));
    const html = renderToStaticMarkup(await Page({ params: params("mise-en-relation") }));
    const brut = html.match(/data-graphe="([^"]*)"/)![1]!.replaceAll("&quot;", '"');
    const graphe = JSON.parse(brut.replaceAll("&amp;", "&")) as Array<Record<string, unknown>>;
    expect(graphe.map((n) => n["@type"])).toEqual([
      "CollectionPage",
      "ItemList",
      "BreadcrumbList",
      "FAQPage",
    ]);
    const liste = graphe[1] as { itemListElement: Array<{ item: { "@id": string } }> };
    expect(liste.itemListElement.map((i) => i.item["@id"])).toEqual([
      `${SITE_URL}/fr/equipe/camille-lyon#person`,
      `${SITE_URL}/fr/equipe/thomas-nantes#person`,
    ]);
    expect((graphe[0] as { isPartOf: { name: string } }).isPartOf.name).toBe("Axion-IA.com");
  });

  it("même rendu que le hub : héros, carte, cartes de personnes, Qui dirige, méthode, Rejoindre, Q/R", async () => {
    m.hub.mockResolvedValue(hubDe(DEUX));
    const html = renderToStaticMarkup(await Page({ params: params("mise-en-relation") }));
    expect(html).toContain("Réserver un appel avec Axion-IA.com");
    expect(html).toContain('id="t-dir"');
    expect(html).toContain("Comment l&#x27;équipe travaille avec vous");
    expect(html.replace(/<[^>]+>/g, "").replace(/\s+/g, " ")).toContain(
      "Rejoindre l’équipe d’Axion-IA.com",
    );
    expect(html).not.toContain("data-bandeau-recrutement");
  });

  it("vocabulaire : jamais « réseau », apporteur, indépendant, prix, Grenoble", async () => {
    m.hub.mockResolvedValue(hubDe(DEUX));
    const html = renderToStaticMarkup(await Page({ params: params("mise-en-relation") }));
    expect(html).toContain('href="/devenir-commercial-ia"');
    const texte = html.replace(/<(script|style)[\s\S]*?<\/\1>/g, "").replace(/<[^>]+>/g, " ");
    expect(texte).toMatch(/Rejoindre l(&#x27;|')équipe Axion-IA\.com/);
    expect(texte).not.toMatch(/r[ée]seau/i);
    expect(texte).not.toMatch(/apporteu|ind[ée]pendant|gratuit|€|grenoble|aucun gain garanti/i);
    expect(texte).not.toMatch(/Axion-IA(?!\.com)/);
  });

  it("ancienne adresse d'un hub → 301 vers l'actuelle", async () => {
    m.hub.mockResolvedValue({ type: "ancien", vers: "mise-en-relation" });
    await expect(Page({ params: params("apport-affaires") })).rejects.toThrow(
      "NEXT_REDIRECT /fr/equipe/mise-en-relation",
    );
  });

  it("interrupteur éteint ou hub absent (lecteur `null`) : la résolution décide, 307 pour une adresse de hub, 404 sinon", async () => {
    m.fiche.mockResolvedValue({ type: "retire" });
    await expect(Page({ params: params("mise-en-relation") })).rejects.toThrow(
      "NEXT_REDIRECT /fr/contact?depuis=relais-equipe#formulaire",
    );
    m.fiche.mockResolvedValue(null);
    await expect(Page({ params: params("mise-en-relation") })).rejects.toThrow("NEXT_NOT_FOUND");
    expect(m.fiche).toHaveBeenCalledWith("mise-en-relation");
  });
});
