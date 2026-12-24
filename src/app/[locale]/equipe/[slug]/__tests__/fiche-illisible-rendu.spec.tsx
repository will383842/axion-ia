/**
 * AU27 A1 : rendu d'une fiche publiée illisible (erreur relancée, version de secours, renvoi 307).
 */
import { render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  resoudre: vi.fn(),
  textes: vi.fn(),
  composer: vi.fn(),
  profil: vi.fn(),
}));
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
vi.mock("@/lib/equipe/repli-fiche", () => ({
  allerAuRepli: vi.fn(),
  apporteurDeLaFiche: vi.fn(async () => null),
  ficheApporteurSollicitable: vi.fn(async () => true),
  ficheEnPause: vi.fn(async () => false),
}));
vi.mock("@/lib/equipe/hubs-type-lecture", () => ({
  resoudreHubType: vi.fn(async () => null),
  hubDuMembre: vi.fn(async () => null),
}));
vi.mock("next-intl", () => ({
  hasLocale: (locales: readonly string[], l: string) => locales.includes(l),
}));
vi.mock("next-intl/server", () => ({ setRequestLocale: vi.fn() }));
vi.mock("@/i18n/routing", () => ({ routing: { locales: ["fr", "en"], pathnames: {} } }));
vi.mock("@/components/equipe/ProfilCollaborateur", () => ({
  ProfilCollaborateur: (p: unknown) => {
    h.profil(p);
    return null;
  },
}));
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
    throw new Error(`TEMPORAIRE ${u}`);
  },
  permanentRedirect: (u: string) => {
    throw new Error(`PERMANENT ${u}`);
  },
}));

import { CIBLE_REPLI } from "@/lib/equipe/repli-fiche-regles";
import PublicAuthorPage from "../page";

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

async function rendre(m: ReturnType<typeof membre>) {
  h.resoudre.mockResolvedValue({ type: "membre", membre: m });
  render(await PublicAuthorPage({ params: Promise.resolve({ locale: "fr", slug: m.slug }) }));
}

const casser = () =>
  h.composer.mockImplementationOnce(() => {
    throw new TypeError(BRUT);
  });

vi.spyOn(console, "error").mockImplementation(() => undefined);

beforeEach(() => {
  h.profil.mockClear();
  h.textes.mockReset().mockResolvedValue({});
});

describe("rendu d'une fiche publiée illisible", () => {
  it("lecture en échec : l'erreur est relancée, rien n'est rendu", async () => {
    h.textes.mockRejectedValue(new Error(BRUT));
    await expect(rendre(membre())).rejects.toThrow(BRUT);
    expect(h.profil).not.toHaveBeenCalled();
  });

  it("composition impossible : version de secours affichée, aucune réponse de la personne", async () => {
    casser();
    await rendre(membre());
    expect(h.profil).toHaveBeenCalled();
    const props = JSON.stringify(h.profil.mock.calls[0]![0]);
    expect(props).toContain("Camille");
    expect(props).not.toContain(BRUT);
  });

  it("composition impossible et pas de version de secours : renvoi 307", async () => {
    casser();
    await expect(rendre(membre({ departmentCode: null }))).rejects.toThrow(
      `TEMPORAIRE ${CIBLE_REPLI}`,
    );
  });
});
