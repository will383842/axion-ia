import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/i18n/navigation", () => ({
  Link: ({
    href,
    children,
    ...r
  }: {
    href: { pathname: string; params: { slug: string } };
    children: React.ReactNode;
  }) => (
    <a href={`/fr${href.pathname.replace("[slug]", href.params.slug)}`} {...r}>
      {children}
    </a>
  ),
}));
vi.mock("@/lib/equipe/collaborateurs", () => ({ listPublishedMembers: vi.fn() }));

import type { MembrePublic } from "@/lib/equipe/depuis-membre";
import { SectionEquipeWilliams } from "@/components/equipe/SectionEquipeWilliams";
import {
  elementsSectionEquipe,
  idListeEquipe,
  jsonLdListeEquipe,
} from "@/lib/equipe/section-williams";

const membre = (p: Partial<MembrePublic> & { slug: string }): MembrePublic => ({
  category: "apporteur",
  firstName: p.slug.charAt(0).toUpperCase() + p.slug.slice(1),
  organizationName: null,
  jobTitle: null,
  headline: "Elle présente Axion-IA.com aux dirigeants.",
  bioMd: null,
  skills: [],
  languages: [],
  categoryAnswers: null,
  questionnaireVersion: null,
  linkedinUrl: null,
  websiteUrl: null,
  citySlug: null,
  afficherVille: true,
  departmentCode: null,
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
  publishedAt: new Date("2026-11-01"),
  updatedAt: new Date("2026-11-02"),
  ...p,
});
const profils = [
  membre({ slug: "camille", firstName: "Camille", locationLabel: "Lyon" }),
  membre({ slug: "marie", firstName: "Marie", locationLabel: "Nantes" }),
  membre({ slug: "karim", firstName: "Karim", locationLabel: "Marseille" }),
  membre({
    slug: "aissata",
    firstName: "Aïssata",
    locationLabel: "Saint-Denis (974)",
    departmentCode: "974",
  }),
  membre({
    slug: "marie-anne",
    firstName: "Marie-Anne-Sophie-Charlotte-Alexandrine",
    locationLabel: "Saint-Remy-lès-Chevreuse-en-Vallée-de-la-Rivière",
  }),
  membre({ slug: "sam", firstName: "Sam", afficherVille: false, locationLabel: "Paris" }),
  membre({ slug: "williams", firstName: "Williams", locationLabel: "Grenoble" }), // fondateur
  membre({ slug: "manon", firstName: "Manon", locationLabel: "Grenoble" }), // exclue du filtre public
  membre({ slug: "questionnaire", firstName: "Quest", locationLabel: "Lyon" }), // slug technique
  membre({ slug: "camille", firstName: "Camille", locationLabel: "Lyon" }), // doublon
  membre({ slug: "vide", firstName: "  ", locationLabel: "Lyon" }),
];

describe("section équipe de la page de Williams", () => {
  const el = elementsSectionEquipe(profils);

  it("garde prénom, ville et slug ; écarte fondateur, doublon, prénom vide ; masque la ville non consentie", () => {
    expect(el.map((e) => e.slug)).toEqual([
      "camille",
      "marie",
      "karim",
      "aissata",
      "marie-anne",
      "sam",
    ]);
    expect(el.find((e) => e.slug === "sam")?.ville).toBeNull();
    expect(el.find((e) => e.slug === "aissata")?.ville).toBe("Saint-Denis");
  });

  it("passe par le filtre public : un slug que la fiche réécrit (ou refuse) est absent de la liste et du JSON-LD", () => {
    const reecrit = membre({ slug: "Karim_Benzema", firstName: "Karim", locationLabel: "Lyon" });
    const technique = membre({ slug: "carte", firstName: "Carte", locationLabel: "Lyon" });
    const sortie = elementsSectionEquipe([reecrit, technique, ...profils.slice(0, 1)]);
    expect(sortie.map((e) => e.slug)).toEqual(["camille"]);
    expect(JSON.stringify(jsonLdListeEquipe(sortie))).not.toMatch(/benzema|carte/i);
  });

  it("rend titre, prénoms, villes, liens, sans photo, sans mot interdit", () => {
    const html = renderToStaticMarkup(<SectionEquipeWilliams elements={el} />);
    expect(html).toContain("L&#x27;équipe d&#x27;Axion-IA.com");
    for (const e of el) {
      expect(html).toContain(`href="/fr/equipe/${e.slug}"`);
      expect(html).toContain(e.prenom);
    }
    expect(html).toContain("Saint-Denis");
    expect(html).not.toContain("Paris");
    expect(html).not.toMatch(/<img|<picture|photo/i);
    const visible = html.replace(/<script[\s\S]*?<\/script>/g, "");
    expect(visible).not.toMatch(/apporteur|indépendant|réseau|commercial/i);
    expect(visible).toMatch(/collaboratrices et collaborateurs/);
  });

  it("JSON-LD : ItemList #equipe, ordre et URLs, sans worksFor ni employee", () => {
    const ld = jsonLdListeEquipe(el);
    expect(ld["@type"]).toBe("ItemList");
    expect(ld["@id"]).toBe(idListeEquipe());
    expect(ld["@id"].endsWith("/fr/equipe/williams#equipe")).toBe(true);
    expect(ld.numberOfItems).toBe(6);
    expect(ld.itemListElement[0]).toMatchObject({ position: 1, name: "Camille" });
    expect(ld.itemListElement[0]?.url).toMatch(/\/fr\/equipe\/camille$/);
    const json = JSON.stringify(ld);
    expect(json).not.toMatch(/worksFor|employee|apporteur|indépendant|réseau|commercial/i);
  });

  it("liste vide : rien", () => {
    expect(renderToStaticMarkup(<SectionEquipeWilliams elements={[]} />)).toBe("");
  });
});
