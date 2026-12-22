import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  resoudre: vi.fn(),
  ligne: vi.fn(),
  empreinte: vi.fn(),
  sollicitable: vi.fn(),
  reglage: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
  permanentRedirect: vi.fn((cible: string) => {
    throw new Error(`PERMANENT ${cible}`);
  }),
  redirect: vi.fn((cible: string) => {
    throw new Error(`TEMPORAIRE ${cible}`);
  }),
}));
vi.mock("@/lib/equipe/collaborateurs", () => ({ resoudreFicheEquipe: m.resoudre }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMember: {
      findFirst: async (a: { where: { status?: string } }) =>
        a.where.status === "publie" ? { id: "mb-1", apporteurReseauId: "app-1" } : m.ligne(),
    },
    teamMemberReglage: { findUnique: m.reglage },
  },
}));
vi.mock("@/lib/equipe/redirections", () => ({ estSlugRedirige: m.empreinte }));
vi.mock("@/server/reviews/collaborateur-actif", () => ({
  collaborateurSollicitable: m.sollicitable,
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
  notFound: m.notFound,
  permanentRedirect: m.permanentRedirect,
  redirect: m.redirect,
}));
vi.mock("@/lib/seo", () => ({
  SITE_URL: "https://axion-ia.com",
  buildProductMetadata: vi.fn(async () => ({})),
}));

import { CIBLE_REPLI } from "@/lib/equipe/repli-fiche-regles";
import PublicAuthorPage, { generateMetadata } from "../page";

const params = (slug: string) => Promise.resolve({ locale: "fr", slug });
const TEMPORAIRE = `TEMPORAIRE ${CIBLE_REPLI}`;

function ligne(status: string, withdrawnBy: string | null, erasureRequestedAt: Date | null = null) {
  m.ligne.mockResolvedValue({ status, withdrawnBy, erasureRequestedAt });
}

beforeEach(() => {
  vi.clearAllMocks();
  m.ligne.mockResolvedValue(null);
  m.empreinte.mockResolvedValue(false);
  m.sollicitable.mockResolvedValue(true);
  m.reglage.mockResolvedValue(null);
});

describe("fiche retirée : renvoi vers le formulaire d'Axion-IA.com", () => {
  it.each([
    "fin_contrat",
    "demission",
    "purge",
    "personne",
    "blocage",
    "admin",
    "retrait_reseau",
    "",
    "inconnu",
  ])("retrait « %s » : 307, jamais 308 (le code ne dit rien de l'état)", async (motif) => {
    m.resoudre.mockResolvedValue({ type: "retire" });
    ligne("retire", motif === "" ? null : motif);
    await expect(PublicAuthorPage({ params: params("marie-lyon") })).rejects.toThrow(TEMPORAIRE);
    expect(m.permanentRedirect).not.toHaveBeenCalled();
  });

  it("effacement demandé ou empreinte d'adresse retirée : 307 aussi", async () => {
    m.resoudre.mockResolvedValue({ type: "retire" });
    ligne("publie", null, new Date());
    await expect(PublicAuthorPage({ params: params("marie-lyon") })).rejects.toThrow(TEMPORAIRE);
    m.ligne.mockResolvedValue(null);
    m.empreinte.mockResolvedValue(true);
    await expect(PublicAuthorPage({ params: params("marie-lyon") })).rejects.toThrow(TEMPORAIRE);
    expect(m.permanentRedirect).not.toHaveBeenCalled();
  });

  it("jamais publiée, slug inconnu ou faute de frappe : 404, aucune redirection", async () => {
    m.resoudre.mockResolvedValue(null);
    ligne("a_valider", null);
    await expect(PublicAuthorPage({ params: params("marie-lyon") })).rejects.toThrow(
      "NEXT_NOT_FOUND",
    );
    m.ligne.mockResolvedValue(null);
    await expect(PublicAuthorPage({ params: params("x") })).rejects.toThrow("NEXT_NOT_FOUND");
    expect(m.redirect).not.toHaveBeenCalled();
    expect(m.permanentRedirect).not.toHaveBeenCalled();
  });

  it("slug mal formé : 404 sans lecture de la base", async () => {
    m.resoudre.mockResolvedValue(null);
    await expect(PublicAuthorPage({ params: params("Pas Un Slug") })).rejects.toThrow(
      "NEXT_NOT_FOUND",
    );
    expect(m.ligne).not.toHaveBeenCalled();
  });

  it("lecture en échec : 307", async () => {
    m.resoudre.mockResolvedValue({ type: "retire" });
    m.ligne.mockRejectedValue(new Error("base indisponible"));
    await expect(PublicAuthorPage({ params: params("marie-lyon") })).rejects.toThrow(TEMPORAIRE);
  });

  it("type de fiche inattendu : 307", async () => {
    m.resoudre.mockResolvedValue({ type: "autre" });
    await expect(PublicAuthorPage({ params: params("marie-lyon") })).rejects.toThrow(TEMPORAIRE);
  });

  it("notFound seulement pour un slug jamais publié, pas pour une fiche retirée", async () => {
    m.resoudre.mockResolvedValue({ type: "retire" });
    await expect(PublicAuthorPage({ params: params("marie-lyon") })).rejects.toThrow(TEMPORAIRE);
    expect(m.notFound).not.toHaveBeenCalled();
  });

  it("locale en : seul cas en 404 (jamais vu d'un client, le proxy redirige avant)", async () => {
    await expect(
      PublicAuthorPage({ params: Promise.resolve({ locale: "en", slug: "x" }) }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
  });
});

describe("apporteur dont le contrat a pris fin, page encore publiée", () => {
  it("non sollicitable : 307, jamais 308", async () => {
    m.resoudre.mockResolvedValue({ type: "membre", membre: { slug: "marie-lyon" } });
    m.sollicitable.mockResolvedValue(false);
    await expect(PublicAuthorPage({ params: params("marie-lyon") })).rejects.toThrow(TEMPORAIRE);
    expect(m.permanentRedirect).not.toHaveBeenCalled();
  });

  it("sollicitable (actif ou préavis) : aucune redirection vers le formulaire", async () => {
    m.resoudre.mockResolvedValue({ type: "membre", membre: { slug: "marie-lyon" } });
    const r = await PublicAuthorPage({ params: params("marie-lyon") }).catch((e: Error) => e);
    expect(String(r)).not.toContain(CIBLE_REPLI);
    expect(m.redirect).not.toHaveBeenCalledWith(CIBLE_REPLI);
  });

  it("en pause : 307 vers Axion-IA.com, jamais 308", async () => {
    m.resoudre.mockResolvedValue({ type: "membre", membre: { slug: "marie-lyon" } });
    m.reglage.mockResolvedValue({ information: "pause" });
    await expect(PublicAuthorPage({ params: params("marie-lyon") })).rejects.toThrow(TEMPORAIRE);
    expect(m.permanentRedirect).not.toHaveBeenCalled();
  });

  it("lecture de l'état en échec : la page reste servie (panne passagère)", async () => {
    m.resoudre.mockResolvedValue({ type: "membre", membre: { slug: "marie-lyon" } });
    m.sollicitable.mockRejectedValue(new Error("base indisponible"));
    await PublicAuthorPage({ params: params("marie-lyon") }).catch(() => undefined);
    expect(m.redirect).not.toHaveBeenCalledWith(CIBLE_REPLI);
  });
});

describe("adresse changée et métadonnées", () => {
  it("deplace → permanentRedirect vers la nouvelle adresse", async () => {
    m.resoudre.mockResolvedValue({ type: "deplace", slug: "marie-lyon" });
    await expect(PublicAuthorPage({ params: params("marie-paris") })).rejects.toThrow(
      "PERMANENT /fr/equipe/marie-lyon",
    );
  });

  it.each([{ type: "retire" }, { type: "deplace", slug: "marie-lyon" }])(
    "métadonnées de $type : noindex, nofollow",
    async (r) => {
      m.resoudre.mockResolvedValue(r);
      expect(await generateMetadata({ params: params("a") })).toEqual({
        robots: "noindex, nofollow",
      });
    },
  );
});
