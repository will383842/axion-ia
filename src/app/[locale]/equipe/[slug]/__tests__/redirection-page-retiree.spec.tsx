import { beforeEach, describe, expect, it, vi } from "vitest";

const { resoudre, permanentRedirect } = vi.hoisted(() => ({
  resoudre: vi.fn(),
  permanentRedirect: vi.fn((cible: string) => {
    throw new Error(`NEXT_REDIRECT:${cible}`);
  }),
}));
vi.mock("@/lib/equipe/collaborateurs", () => ({ resoudreFicheEquipe: resoudre }));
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
  permanentRedirect,
}));
vi.mock("@/lib/seo", () => ({
  SITE_URL: "https://axion-ia.com",
  buildProductMetadata: vi.fn(async () => ({})),
}));

import PublicAuthorPage, { generateMetadata } from "../page";

const params = (slug: string) => Promise.resolve({ locale: "fr", slug });

beforeEach(() => {
  vi.clearAllMocks();
});

describe("page d'une fiche retirée (404) ou déplacée (308)", () => {
  it("B3 : retire → 404 (notFound), plus de 308 vers la liste (désindexation rapide)", async () => {
    resoudre.mockResolvedValue({ type: "retire" });
    await expect(PublicAuthorPage({ params: params("marie-lyon") })).rejects.toThrow(
      "NEXT_NOT_FOUND",
    );
    expect(permanentRedirect).not.toHaveBeenCalled();
  });

  it("deplace → permanentRedirect vers la nouvelle adresse", async () => {
    resoudre.mockResolvedValue({ type: "deplace", slug: "marie-lyon" });
    await expect(PublicAuthorPage({ params: params("marie-paris") })).rejects.toThrow(
      "NEXT_REDIRECT:/fr/equipe/marie-lyon",
    );
    expect(permanentRedirect).toHaveBeenCalledWith("/fr/equipe/marie-lyon");
  });

  it("rien → 404, pas de redirection", async () => {
    resoudre.mockResolvedValue(null);
    await expect(PublicAuthorPage({ params: params("x") })).rejects.toThrow("NEXT_NOT_FOUND");
    expect(permanentRedirect).not.toHaveBeenCalled();
  });

  it.each([{ type: "retire" }, { type: "deplace", slug: "marie-lyon" }])(
    "métadonnées de $type : noindex, nofollow",
    async (r) => {
      resoudre.mockResolvedValue(r);
      expect(await generateMetadata({ params: params("a") })).toEqual({
        robots: "noindex, nofollow",
      });
    },
  );
});
