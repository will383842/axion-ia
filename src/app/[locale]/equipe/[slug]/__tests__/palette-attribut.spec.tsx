import { isValidElement, type ReactElement, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { resoudre } = vi.hoisted(() => ({ resoudre: vi.fn() }));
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
vi.mock("@/components/epingles/InfographiesDeLaPage", () => ({ InfographiesDeLaPage: () => null }));
vi.mock("@/components/marketing/JsonLd", () => ({ JsonLd: () => null }));
vi.mock("@/components/marketing/JsonLdGraph", () => ({ JsonLdGraph: () => null }));
vi.mock("@/components/nav/Breadcrumbs", () => ({ Breadcrumbs: () => null }));
vi.mock("@/components/equipe/hub-type/PageHubType", () => ({ PageHubType: () => null }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/lib/seo", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/seo")>()),
  buildProductMetadata: vi.fn(async () => ({})),
}));

// Refonte 2027 : la clé « equipe-williams » reste éteinte ; la route ne charge pas l'aperçu admin (auth) ici.
vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: async () => false,
  avecApercu: (_: string, meta: unknown) => meta,
}));

import PublicAuthorPage from "../page";

const D = new Date("2026-11-01T10:00:00Z");
const membre = (categoryAnswers: unknown) => ({
  slug: "camille",
  category: "developpeur",
  firstName: "Camille",
  organizationName: null,
  jobTitle: "Développeuse",
  headline: "Camille développe des outils sur mesure pour les TPE.",
  bioMd: "x".repeat(320),
  skills: ["a", "b", "c"],
  languages: ["Anglais"],
  categoryAnswers,
  questionnaireVersion: null,
  linkedinUrl: null,
  websiteUrl: null,
  citySlug: null,
  departmentCode: null,
  locationLabel: null,
  latitude: null,
  longitude: null,
  showOnMap: false,
  photoKind: "reelle",
  photoUrl256: "/api/equipe/photo/j/256",
  photoUrl1024: "/api/equipe/photo/j/1024",
  photoAlt: null,
  photoConsentAt: D,
  linkedinConsentAt: null,
  publishedAt: D,
  updatedAt: D,
});

/** Parcourt l'arbre React rendu (sans le monter) et rend l'élément `FicheAvecPalette`. */
function racineFiche(n: ReactNode): ReactElement<Record<string, unknown>> | null {
  if (Array.isArray(n)) {
    for (const e of n) {
      const r = racineFiche(e);
      if (r) return r;
    }
    return null;
  }
  if (!isValidElement(n)) return null;
  const el = n as ReactElement<Record<string, unknown>>;
  if ((el.type as { name?: string }).name === "FicheAvecPalette") return el;
  return racineFiche(el.props["children"] as ReactNode);
}

async function rendre(slug: string) {
  const arbre = await PublicAuthorPage({ params: Promise.resolve({ locale: "fr", slug }) });
  return racineFiche(arbre as ReactNode);
}

beforeEach(() => vi.clearAllMocks());

describe("attribut data-palette posé par la route", () => {
  it.each(["collaboratrice", "collaborateur"])("presenteeComme %s", async (valeur) => {
    resoudre.mockResolvedValue({
      type: "membre",
      membre: membre({ commun: { presenteeComme: valeur } }),
    });
    const racine = await rendre("camille");
    expect(racine?.props["palette"]).toBe(valeur);
  });

  it.each([null, {}, { commun: {} }, { commun: { presenteeComme: "autre" } }])(
    "absent ou autre valeur (%j) : attribut absent",
    async (reponses) => {
      resoudre.mockResolvedValue({ type: "membre", membre: membre(reponses) });
      const racine = await rendre("camille");
      expect(racine).not.toBeNull();
      expect(racine?.props["palette"]).toBeNull();
    },
  );

  it("Williams : aucune racine de palette", async () => {
    const racine = await rendre("williams");
    expect(racine).toBeNull();
  });
});
