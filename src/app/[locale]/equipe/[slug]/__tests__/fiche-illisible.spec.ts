/**
 * AU27 A1 : une fiche impossible à lire ou à composer ne montre JAMAIS la réponse brute de la personne.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  resoudre: vi.fn(),
  textes: vi.fn(),
  composer: vi.fn(),
  indexables: vi.fn(),
}));
vi.mock("@/lib/equipe/provisoire-lecture", () => ({ generiquesIndexables: h.indexables }));
vi.mock("@/lib/equipe/collaborateurs", () => ({
  resoudreFicheEquipe: h.resoudre,
  lireReperesFiche: vi.fn(async () => ({ memberId: "m1", arriveeLe: null })),
}));
vi.mock("@/server/equipe/textes/lecture", () => ({ lireTextesEnVigueur: h.textes }));
vi.mock("@/lib/equipe/depuis-membre", async (importOriginal) => {
  const reel = await importOriginal<typeof import("@/lib/equipe/depuis-membre")>();
  h.composer.mockImplementation(reel.ficheDepuisMembre);
  return { ...reel, ficheDepuisMembre: h.composer };
});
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
  redirect: (u: string) => {
    throw new Error(`REDIRECT:${u}`);
  },
}));

import { generateMetadata } from "../page";

const D = new Date("2026-11-01T10:00:00Z");
const BRUT = "Réponse brute à ne jamais publier";

function membre(sur: Record<string, unknown> = {}) {
  return {
    slug: "camille",
    category: "apporteur",
    firstName: "Camille",
    organizationName: null,
    jobTitle: BRUT,
    headline: null,
    bioMd: BRUT,
    skills: [],
    languages: [],
    categoryAnswers: { categorie: { parcours: BRUT } },
    questionnaireVersion: "v2",
    linkedinUrl: null,
    websiteUrl: null,
    citySlug: null,
    afficherVille: false,
    departmentCode: "69",
    locationLabel: null,
    latitude: null,
    longitude: null,
    showOnMap: false,
    photoKind: "avatar",
    photoUrl256: null,
    photoUrl1024: null,
    photoAlt: null,
    photoConsentAt: null,
    linkedinConsentAt: null,
    publishedAt: D,
    updatedAt: D,
    ...sur,
  };
}

const meta = (m: ReturnType<typeof membre>) => {
  h.resoudre.mockResolvedValue({ type: "membre", membre: m });
  return generateMetadata({ params: Promise.resolve({ locale: "fr", slug: m.slug }) });
};

const journal = vi.spyOn(console, "error").mockImplementation(() => undefined);

beforeEach(() => {
  journal.mockClear();
  h.textes.mockReset().mockResolvedValue({});
  h.indexables.mockReset().mockResolvedValue(true);
});

describe("fiche publiée illisible", () => {
  it("lecture en échec (panne passagère) : l'erreur remonte, rien n'est mis en cache", async () => {
    h.textes.mockRejectedValue(new Error(BRUT));
    await expect(meta(membre())).rejects.toThrow(BRUT);
    expect(journal).toHaveBeenCalled();
    expect(JSON.stringify(journal.mock.calls)).not.toContain(BRUT);
  });

  it("composition impossible : version générique, aucune réponse de la personne", async () => {
    h.composer.mockImplementationOnce(() => {
      throw new TypeError(BRUT);
    });
    const m = await meta(membre());
    expect((m.title as { absolute: string }).absolute).toContain("Camille");
    expect(JSON.stringify(m)).not.toContain(BRUT);
    expect(JSON.stringify(journal.mock.calls)).not.toContain(BRUT);
  });

  it("composition impossible et pas de version générique : page hors des moteurs", async () => {
    h.composer.mockImplementationOnce(() => {
      throw new TypeError(BRUT);
    });
    const m = await meta(membre({ departmentCode: null }));
    expect(m).toEqual({ robots: "noindex, nofollow" });
  });

  it.each([true, false])(
    "version de secours : suit le coupe-circuit des pages génériques (indexables = %s)",
    async (indexables) => {
      h.indexables.mockResolvedValue(indexables);
      h.composer.mockImplementationOnce(() => {
        throw new TypeError(BRUT);
      });
      const m = await meta(membre());
      expect(m.robots).toMatchObject({ index: indexables, follow: true });
    },
  );

  it("fiche lisible : le coupe-circuit des pages génériques ne la touche pas", async () => {
    h.indexables.mockResolvedValue(false);
    const m = await meta(membre());
    expect(m.robots).toMatchObject({ index: true, follow: true });
  });
});
