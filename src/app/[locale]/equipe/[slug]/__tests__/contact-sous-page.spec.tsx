import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { resoudre, actif } = vi.hoisted(() => ({ resoudre: vi.fn(), actif: vi.fn() }));
vi.mock("@/lib/equipe/collaborateurs", () => ({ resoudreFicheEquipe: resoudre }));
vi.mock("@/server/equipe/interrupteurs", () => ({ interrupteurEquipeActif: actif }));
vi.mock("@/features/unified-contact/actions-equipe", () => ({
  submitContactEquipeAction: vi.fn(),
}));
vi.mock("@/features/unified-contact/actions", () => ({
  submitUnifiedContactAction: vi.fn(),
  finaliserPiecesJointesAction: vi.fn(),
}));
vi.mock("next-intl", () => ({
  hasLocale: (locales: readonly string[], l: string) => locales.includes(l),
  useLocale: () => "fr",
}));
vi.mock("next-intl/server", () => ({ setRequestLocale: vi.fn() }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  usePathname: () => "/fr/equipe/marie-lyon/contact",
}));
vi.mock("@/i18n/routing", () => ({ routing: { locales: ["fr", "en"], pathnames: {} } }));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: unknown; children?: React.ReactNode }) => (
    <a href={typeof href === "string" ? href : "/"}>{children}</a>
  ),
}));
vi.mock("@/components/nav/Breadcrumbs", () => ({ Breadcrumbs: () => null }));
vi.mock("@/components/marketing/JsonLd", () => ({
  JsonLd: ({ data }: { data: unknown }) => <script data-ld={JSON.stringify(data)} />,
}));
vi.mock("@/lib/seo", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/seo")>()),
  buildProductMetadata: vi.fn(async () => ({})),
}));

import SousPage, { generateMetadata } from "../contact/page";

const D = new Date("2026-11-01T10:00:00Z");
function membre(sur: Record<string, unknown> = {}) {
  return {
    slug: "marie-lyon",
    category: "apporteur",
    firstName: "Marie",
    organizationName: null,
    jobTitle: "Collaboratrice",
    headline: "Marie accompagne les dirigeants de TPE et PME.",
    bioMd: "x".repeat(320),
    skills: ["a", "b", "c"],
    languages: ["Français"],
    categoryAnswers: { commun: { presenteeComme: "collaboratrice" } },
    questionnaireVersion: "v2",
    afficherVille: true,
    linkedinUrl: null,
    websiteUrl: null,
    citySlug: "lyon",
    departmentCode: "69",
    locationLabel: "Lyon (69)",
    latitude: null,
    longitude: null,
    showOnMap: true,
    photoKind: "reelle",
    photoUrl256: "/api/equipe/photo/j/256",
    photoUrl1024: "/api/equipe/photo/j/1024",
    photoAlt: null,
    photoConsentAt: D,
    linkedinConsentAt: null,
    publishedAt: D,
    updatedAt: D,
    ...sur,
  };
}
const params = (slug = "marie-lyon", locale = "fr") => Promise.resolve({ locale, slug });

beforeEach(() => {
  vi.clearAllMocks();
  actif.mockResolvedValue(true);
  resoudre.mockResolvedValue({ type: "membre", membre: membre() });
});

describe("sous-page de contact [E1b]", () => {
  it("(1) interrupteur éteint → notFound", async () => {
    actif.mockResolvedValue(false);
    await expect(SousPage({ params: params() })).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("(1) locale en, ou fiche absente, ou non collaborateur du réseau → notFound", async () => {
    await expect(SousPage({ params: params("marie-lyon", "en") })).rejects.toThrow(
      "NEXT_NOT_FOUND",
    );
    resoudre.mockResolvedValue(null);
    await expect(SousPage({ params: params() })).rejects.toThrow("NEXT_NOT_FOUND");
    resoudre.mockResolvedValue({ type: "membre", membre: membre({ category: "developpeur" }) });
    await expect(SousPage({ params: params() })).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("(2) robots noindex, titre absolu mot pour mot", async () => {
    const m = await generateMetadata({ params: params() });
    expect(m.robots).toEqual({ index: false, follow: true });
    expect(m.title).toEqual({
      absolute: "Écrire à Marie, collaboratrice Axion-IA.com à Lyon",
    });
  });

  it("(2) interrupteur éteint : noindex aussi, sans titre", async () => {
    actif.mockResolvedValue(false);
    const m = await generateMetadata({ params: params() });
    expect(m.robots).toEqual({ index: false, follow: false });
  });

  it("(2) titre au-delà de 60 caractères : coupé après le prénom", async () => {
    resoudre.mockResolvedValue({
      type: "membre",
      membre: membre({ firstName: "Marie-Hélène-Joséphine", slug: "mhj-lyon" }),
    });
    const m = await generateMetadata({ params: params("mhj-lyon") });
    expect(m.title).toEqual({ absolute: "Écrire à Marie-Hélène-Joséphine" });
  });

  it("(3) rend le titre, la case de rappel, la ligne légale une seule fois, rien d'interdit", async () => {
    const html = renderToStaticMarkup(await SousPage({ params: params() }));
    expect(html).toContain("Écrire à Marie</h1>");
    expect(html).toContain("Je souhaite, si possible, être rappelé par Marie");
    expect(html).toContain("SIRET de votre entreprise (facultatif)");
    expect(html).toContain(
      "Votre message arrive chez Axion-IA.com, qui vous répond et vous rappelle. Marie, collaboratrice du réseau Axion-IA.com, peut en être informée.",
    );
    const ligne =
      "Les collaborateurs d&#x27;Axion-IA.com exercent sous leur propre statut professionnel.";
    expect(html.split(ligne).length - 1).toBe(1);
    expect(html.replace(ligne, "")).not.toMatch(/indépendant|freelance|apporteur d/i);
    // Le nom du ContactPage suit le titre.
    expect(html).toContain("Écrire à Marie, collaboratrice Axion-IA.com à Lyon");
  });

  it("(3) accord masculin et accord inconnu", async () => {
    resoudre.mockResolvedValue({
      type: "membre",
      membre: membre({ categoryAnswers: { commun: { presenteeComme: "collaborateur" } } }),
    });
    expect(renderToStaticMarkup(await SousPage({ params: params() }))).toContain(
      "Marie, collaborateur du réseau Axion-IA.com, peut en être informé.",
    );
    resoudre.mockResolvedValue({ type: "membre", membre: membre({ categoryAnswers: null }) });
    expect(renderToStaticMarkup(await SousPage({ params: params() }))).toContain(
      "Marie, du réseau des collaborateurs d&#x27;Axion-IA.com, peut en être informé(e).",
    );
  });
});
