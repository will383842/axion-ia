import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import type { MembrePublic } from "@/lib/equipe/depuis-membre";

const m = vi.hoisted(() => ({
  actif: vi.fn(async (_cle: string) => true),
  liste: vi.fn(async (): Promise<unknown[]> => []),
}));

vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { blocRegions: "equipe.bloc_regions" },
  interrupteurEquipeActif: m.actif,
}));
vi.mock("@/lib/equipe/collaborateurs", () => ({ listPublishedMembers: m.liste }));
vi.mock("next/image", () => ({
  default: ({ fill: _f, priority: _p, ...props }: Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
    <img {...(props as object)} />
  ),
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({
    href,
    children,
    ...r
  }: {
    href: string | { pathname: string; params: { slug: string } };
    children: React.ReactNode;
  }) => (
    <a
      href={typeof href === "string" ? href : href.pathname.replace("[slug]", href.params.slug)}
      {...r}
    >
      {children}
    </a>
  ),
}));

import { CollaborateursProches } from "../CollaborateursProches";

const membre = (slug: string, p: Partial<MembrePublic> = {}): MembrePublic => ({
  slug,
  category: "apporteur",
  firstName: slug.charAt(0).toUpperCase() + slug.slice(1),
  organizationName: null,
  jobTitle: "Collaboratrice",
  headline: "Elle présente Axion-IA.com aux dirigeants.",
  bioMd: "x".repeat(320),
  skills: ["a", "b", "c"],
  languages: [],
  categoryAnswers: null,
  questionnaireVersion: null,
  linkedinUrl: null,
  websiteUrl: "https://exemple.fr",
  citySlug: "rennes",
  afficherVille: true,
  departmentCode: "35",
  locationLabel: null,
  latitude: null,
  longitude: null,
  showOnMap: false,
  photoKind: "reelle",
  photoUrl256: "/p/a-256.webp",
  photoUrl1024: "/p/a-1024.webp",
  photoAlt: null,
  photoConsentAt: new Date("2026-11-01"),
  linkedinConsentAt: null,
  publishedAt: new Date("2026-11-01"),
  updatedAt: new Date("2026-11-02"),
  ...p,
});

const html = async (props: { regionSlug: string; citySlug?: string }) => {
  const el = await CollaborateursProches(props);
  return el === null ? "" : renderToStaticMarkup(el);
};

beforeEach(() => {
  m.actif.mockReset().mockResolvedValue(true);
  m.liste.mockReset().mockResolvedValue([membre("alice")]);
});

describe("CollaborateursProches", () => {
  it("interrupteur éteint : rien, et aucune lecture de la base", async () => {
    m.actif.mockResolvedValue(false);
    expect(await html({ regionSlug: "bretagne" })).toBe("");
    expect(m.actif).toHaveBeenCalledWith("equipe.bloc_regions");
    expect(m.liste).not.toHaveBeenCalled();
  });

  it("liste vide : rien", async () => {
    m.liste.mockResolvedValue([]);
    expect(await html({ regionSlug: "bretagne" })).toBe("");
  });

  it("lecture en échec : rien, jamais d'exception", async () => {
    m.liste.mockRejectedValue(new Error("base"));
    expect(await html({ regionSlug: "bretagne" })).toBe("");
  });

  it("région : titre, texte d'en-tête fixe, carte avec lien", async () => {
    const h = await html({ regionSlug: "bretagne" });
    expect(h).toContain(
      'Les collaborateurs d&#x27;<span class="whitespace-nowrap">Axion-IA.com</span> en Bretagne',
    );
    expect(h).toContain(
      "Des collaboratrices et collaborateurs d&#x27;Axion-IA.com présentent Axion-IA.com aux dirigeants près de chez eux. Le travail est réalisé par Axion-IA.com.",
    );
    expect(h).toContain('href="/equipe/alice"');
    expect(h).toContain("Alice");
  });

  it("ville : titre « à Rennes »", async () => {
    const h = await html({ regionSlug: "bretagne", citySlug: "rennes" });
    expect(h).toContain("à Rennes");
  });

  it("plus de 12 sur une région : lien « Voir tous les collaborateurs »", async () => {
    m.liste.mockResolvedValue(Array.from({ length: 14 }, (_, i) => membre(`p${i}`)));
    const h = await html({ regionSlug: "bretagne" });
    expect(h).toContain("Voir tous les collaborateurs");
    expect(h).toContain('href="/equipe"');
  });

  it("aucun mot interdit ni JSON-LD, « Axion-IA.com » partout", async () => {
    const h = await html({ regionSlug: "bretagne" });
    expect(h).not.toMatch(
      /ld\+json|indépendant|freelance|apporteur d|couvre|responsable de|territoire/i,
    );
    expect(h).not.toMatch(/Axion-IA(?!\.com)/);
  });
});
