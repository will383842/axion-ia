import { beforeEach, describe, expect, it, vi } from "vitest";

const { resoudre, indexables } = vi.hoisted(() => ({ resoudre: vi.fn(), indexables: vi.fn() }));
vi.mock("@/lib/equipe/provisoire-lecture", () => ({ generiquesIndexables: indexables }));
vi.mock("@/lib/equipe/collaborateurs", () => ({
  resoudreFicheEquipe: resoudre,
  listPublishedMembers: async () => [],
}));
vi.mock("next-intl", () => ({
  hasLocale: (locales: readonly string[], l: string) => locales.includes(l),
}));
vi.mock("next-intl/server", () => ({ setRequestLocale: vi.fn() }));
vi.mock("@/i18n/routing", () => ({ routing: { locales: ["fr", "en"], pathnames: {} } }));
vi.mock("@/components/equipe/ProfilCollaborateur", () => ({ ProfilCollaborateur: () => null }));
vi.mock("@/components/equipe/TransparenceIaAuteur", () => ({ TransparenceIaAuteur: () => null }));
vi.mock("@/components/equipe/SectionEquipeWilliams", () => ({
  SectionEquipeWilliams: () => null,
  chargerSectionEquipe: async () => [],
}));
vi.mock("@/components/marketing/JsonLd", () => ({ JsonLd: () => null }));
vi.mock("@/components/marketing/JsonLdGraph", () => ({ JsonLdGraph: () => null }));
vi.mock("@/components/nav/Breadcrumbs", () => ({ Breadcrumbs: () => null }));
vi.mock("@/components/equipe/hub-type/PageHubType", () => ({ PageHubType: () => null }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/lib/seo", () => ({
  SITE_URL: "https://axion-ia.com",
  buildProductMetadata: vi.fn(async (o: { path: string; description?: string }) => ({
    description: o.description,
    alternates: { canonical: `https://axion-ia.com/fr${o.path}` },
    // Le gabarit du site rend `index` par défaut : la page provisoire doit le surcharger.
    robots: { index: true, follow: true },
  })),
}));

import { generateMetadata } from "../page";
import { ROBOTS_INDEXABLE } from "@/lib/seo/apercus-larges";

const params = (slug: string) => Promise.resolve({ locale: "fr", slug });

const PROVISOIRE = {
  type: "provisoire",
  fiche: {
    slug: "marie-isere",
    prenom: "Marie",
    departementCode: "38",
    ville: null,
    signeAt: new Date("2026-12-16T08:00:00Z"),
    provisoireEnLigneAt: new Date("2026-12-16T09:00:00Z"),
  },
};

beforeEach(() => {
  vi.clearAllMocks();
  indexables.mockResolvedValue(true);
});

describe("generateMetadata : page générique", () => {
  it("index, follow ; canonique sur elle-même ; titre et description propres au prénom et au département ; pas d'image de partage", async () => {
    resoudre.mockResolvedValue(PROVISOIRE);
    const m = await generateMetadata({ params: params("marie-isere") });
    expect(m.robots).toEqual(ROBOTS_INDEXABLE);
    expect(m.alternates?.canonical).toBe("https://axion-ia.com/fr/equipe/marie-isere");
    const titre = (m.title as { absolute: string }).absolute;
    expect(titre).toContain("Marie");
    expect(String(m.description)).toContain("Marie");
    expect(String(m.description)).not.toMatch(/provisoire|apporteur/i);
    expect(JSON.stringify(m.openGraph ?? {})).not.toMatch(/api\/og\/equipe/);
  });
  it("coupe-circuit « Retirer les pages génériques de Google » actionné : noindex, follow ; le reste de la métadonnée est identique", async () => {
    resoudre.mockResolvedValue(PROVISOIRE);
    const allume = await generateMetadata({ params: params("marie-isere") });
    indexables.mockResolvedValue(false);
    const eteint = await generateMetadata({ params: params("marie-isere") });
    expect(eteint.robots).toEqual({ index: false, follow: true });
    expect({ ...eteint, robots: undefined }).toEqual({ ...allume, robots: undefined });
  });
  it("un autre prénom, un autre département : un autre titre et une autre description", async () => {
    resoudre.mockResolvedValue(PROVISOIRE);
    const a = await generateMetadata({ params: params("marie-isere") });
    resoudre.mockResolvedValue({
      ...PROVISOIRE,
      fiche: { ...PROVISOIRE.fiche, slug: "noe-vendee", prenom: "Noé", departementCode: "85" },
    });
    const b = await generateMetadata({ params: params("noe-vendee") });
    expect(a.title).not.toEqual(b.title);
    expect(a.description).not.toEqual(b.description);
  });
});
