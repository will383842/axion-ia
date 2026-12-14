import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/equipe/collaborateurs", () => ({ listPublishedMembers: vi.fn() }));

import { SectionEquipeWilliams } from "@/components/equipe/SectionEquipeWilliams";
import {
  elementsSectionEquipe,
  idListeEquipe,
  jsonLdListeEquipe,
} from "@/lib/equipe/section-williams";

const base = { category: "apporteur", afficherVille: true, citySlug: null, departmentCode: null };
const profils = [
  { ...base, slug: "camille-lyon", firstName: "Camille", locationLabel: "Lyon" }, // neutre
  { ...base, slug: "marie-nantes", firstName: "Marie", locationLabel: "Nantes" }, // féminin
  { ...base, slug: "karim-marseille", firstName: "Karim", locationLabel: "Marseille" }, // masculin
  {
    ...base,
    slug: "aissata-saint-denis-974",
    firstName: "Aïssata",
    locationLabel: "Saint-Denis (974)",
    departmentCode: "974",
  }, // hors métropole
  {
    ...base,
    slug: "marie-anne-de-la-tour",
    firstName: "Marie-Anne-Sophie-Charlotte-Alexandrine",
    locationLabel: "Saint-Remy-lès-Chevreuse-en-Vallée-de-la-Rivière",
  }, // longs
  {
    ...base,
    category: "expert",
    slug: "joao-lisbonne",
    firstName: "João",
    locationLabel: "Lisbonne",
  }, // hors France
  { ...base, slug: "sam", firstName: "Sam", afficherVille: false, locationLabel: "Paris" }, // ville masquée
  { ...base, slug: "williams", firstName: "Williams", locationLabel: "Grenoble" }, // fondateur
  { ...base, slug: "camille-lyon", firstName: "Camille", locationLabel: "Lyon" }, // doublon
  { ...base, slug: "vide", firstName: "  ", locationLabel: "Lyon" },
];

describe("section équipe de la page de Williams", () => {
  const el = elementsSectionEquipe(profils);

  it("garde prénom, ville et slug ; écarte fondateur, doublon, prénom vide ; masque la ville non consentie", () => {
    expect(el.map((e) => e.slug)).toEqual([
      "camille-lyon",
      "marie-nantes",
      "karim-marseille",
      "aissata-saint-denis-974",
      "marie-anne-de-la-tour",
      "joao-lisbonne",
      "sam",
    ]);
    expect(el.find((e) => e.slug === "sam")?.ville).toBeNull();
    expect(el.find((e) => e.slug === "aissata-saint-denis-974")?.ville).toBe("Saint-Denis");
    expect(el.find((e) => e.slug === "joao-lisbonne")?.ville).toBe("Lisbonne");
  });

  it("rend titre, prénoms, villes, liens, sans photo, sans mot interdit", () => {
    const html = renderToStaticMarkup(<SectionEquipeWilliams elements={el} />);
    expect(html).toContain("L&#x27;équipe d&#x27;Axion-IA.com");
    for (const e of el) {
      expect(html).toContain(`href="/fr/equipe/${e.slug}"`);
      expect(html).toContain(e.prenom);
    }
    expect(html).toContain("Lisbonne");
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
    expect(ld.numberOfItems).toBe(7);
    expect(ld.itemListElement[0]).toMatchObject({ position: 1, name: "Camille" });
    expect(ld.itemListElement[0]?.url).toMatch(/\/fr\/equipe\/camille-lyon$/);
    const json = JSON.stringify(ld);
    expect(json).not.toMatch(/worksFor|employee|apporteur|indépendant|réseau|commercial/i);
  });

  it("liste vide : rien", () => {
    expect(renderToStaticMarkup(<SectionEquipeWilliams elements={[]} />)).toBe("");
  });
});
