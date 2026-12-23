import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { resoudre, actif } = vi.hoisted(() => ({ resoudre: vi.fn(), actif: vi.fn() }));
vi.mock("@/lib/equipe/collaborateurs", () => ({ resoudreFicheEquipe: resoudre }));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { logoPhoto: "equipe.logo_photo" },
  interrupteurEquipeActif: actif,
}));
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
  redirect: (cible: string) => {
    throw new Error(`NEXT_REDIRECT ${cible}`);
  },
  permanentRedirect: () => {
    throw new Error("PERMANENT_INTERDIT");
  },
  usePathname: () => "/fr/equipe/marie-lyon/contact",
}));
const { sollicitable, enPause } = vi.hoisted(() => ({
  sollicitable: vi.fn(),
  enPause: vi.fn(),
}));
vi.mock("@/lib/equipe/repli-fiche", () => ({
  apporteurDeLaFiche: vi.fn(async () => "app-1"),
  ficheApporteurSollicitable: sollicitable,
  ficheEnPause: enPause,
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
  sollicitable.mockResolvedValue(true);
  enPause.mockResolvedValue(false);
  resoudre.mockResolvedValue({ type: "membre", membre: membre() });
});

describe("sous-page de contact [E1b]", () => {
  const REPLI = "NEXT_REDIRECT /fr/contact?depuis=relais-equipe#formulaire";

  it("(1) interrupteur éteint, page active → 307 vers le formulaire rattaché à la page", async () => {
    actif.mockResolvedValue(false);
    await expect(SousPage({ params: params() })).rejects.toThrow(
      "NEXT_REDIRECT /fr/contact?depuis=equipe-marie-lyon#formulaire",
    );
  });

  it("(1) locale en ou adresse jamais en ligne → 404 ; fiche retirée ou hors réseau → 307 vers Axion-IA.com", async () => {
    await expect(SousPage({ params: params("marie-lyon", "en") })).rejects.toThrow(
      "NEXT_NOT_FOUND",
    );
    resoudre.mockResolvedValue(null);
    await expect(SousPage({ params: params() })).rejects.toThrow("NEXT_NOT_FOUND");
    expect((await generateMetadata({ params: params() })).robots).toEqual({
      index: false,
      follow: false,
    });
    resoudre.mockResolvedValue({ type: "retire" });
    await expect(SousPage({ params: params() })).rejects.toThrow(REPLI);
    resoudre.mockResolvedValue({ type: "membre", membre: membre({ category: "developpeur" }) });
    await expect(SousPage({ params: params() })).rejects.toThrow(REPLI);
  });

  it("(1) base en panne → 307, jamais 404", async () => {
    resoudre.mockRejectedValue(new Error("base indisponible"));
    await expect(SousPage({ params: params() })).rejects.toThrow(REPLI);
  });

  it("(1) adresse changée → 307 vers la sous-page de la nouvelle adresse", async () => {
    resoudre.mockResolvedValue({ type: "deplace", slug: "marie-paris" });
    await expect(SousPage({ params: params() })).rejects.toThrow(
      "NEXT_REDIRECT /fr/equipe/marie-paris/contact",
    );
  });

  it("(1) apporteur dont le contrat a pris fin → 307 vers Axion-IA.com, jamais 308", async () => {
    sollicitable.mockResolvedValue(false);
    await expect(SousPage({ params: params() })).rejects.toThrow(REPLI);
  });

  it("(1) apporteur en pause → 307 vers Axion-IA.com", async () => {
    enPause.mockResolvedValue(true);
    await expect(SousPage({ params: params() })).rejects.toThrow(REPLI);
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

  it("(3) rend la structure demandée, la ligne légale une seule fois, rien d'interdit", async () => {
    const html = renderToStaticMarkup(await SousPage({ params: params() }));
    expect(html).toContain("Écrire à Marie</h1>");
    expect(html).toContain(
      "Quelques lignes suffisent. Votre message arrive chez Axion-IA.com, qui vous répond.",
    );
    expect(html).toContain("Mise en relation");
    expect(html).toContain("Lyon");
    expect(html).toContain("Revenir à la page de Marie");
    expect(html).toContain('href="/equipe/marie-lyon"');
    for (const libelle of [
      "Prénom et nom",
      "Entreprise",
      "SIRET (facultatif)",
      "Pas de SIRET ? Le nom de l&#x27;entreprise suffit.",
      "E-mail",
      "Téléphone (facultatif)",
      "J&#x27;accepte d&#x27;être rappelé(e) par Marie ou par Axion-IA.com au sujet de cette demande.",
      "Votre message",
      "politique de confidentialité",
      "Envoyer à Axion-IA.com",
      "Axion-IA.com peut transmettre votre message et vos coordonnées à Marie",
      "Réserver un appel",
      "Ce qui se passe ensuite",
    ]) {
      expect(html).toContain(libelle);
    }
    expect(html.match(/<li>Vous écrivez à Marie|<ol class="text-fg-soft/g)?.length).toBeGreaterThan(
      0,
    );
    const ligne =
      "Les collaborateurs d&#x27;Axion-IA.com exercent sous leur propre statut professionnel.";
    expect(html.split(ligne).length - 1).toBe(1);
    expect(html.replace(ligne, "")).not.toMatch(
      /indépendant|freelance|apporteur|réseau|commercial/i,
    );
    expect(html).not.toMatch(/Dupont|nom de famille/i);
    // Le nom du ContactPage suit le titre.
    expect(html).toContain("Écrire à Marie, collaboratrice Axion-IA.com à Lyon");
  });

  it("(3) accord masculin et accord inconnu", async () => {
    resoudre.mockResolvedValue({
      type: "membre",
      membre: membre({ categoryAnswers: { commun: { presenteeComme: "collaborateur" } } }),
    });
    const m = renderToStaticMarkup(await SousPage({ params: params() }));
    expect(m).toContain("Quelques lignes suffisent. Votre message arrive");
    expect(m).toContain("être rappelé(e) par Marie");
    resoudre.mockResolvedValue({ type: "membre", membre: membre({ categoryAnswers: null }) });
    const n = renderToStaticMarkup(await SousPage({ params: params() }));
    expect(n).toContain("Quelques lignes suffisent. Votre message arrive");
    expect(n).toContain("être rappelé(e) par Marie");
  });
});
