import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { describe, expect, it } from "vitest";
import { buildGrapheCollaborateur } from "@/lib/seo/collaborateur-jsonld";
import { fichePublique } from "../regles";
import { ficheDepuisMembre, type MembrePublic } from "../depuis-membre";
import { CAMILLE_V2 } from "../__fixtures__/camille-v2";
import { altPortrait } from "../reponse-courte";
import { PortraitCollaborateur } from "@/components/equipe/PortraitCollaborateur";

const C = new Date("2026-11-01T10:00:00Z");
const m = (sur: Partial<MembrePublic> = {}): MembrePublic =>
  ({
    slug: "camille",
    category: "apporteur",
    firstName: "Camille",
    organizationName: null,
    jobTitle: "Formatrice",
    headline: "Camille forme les équipes des TPE et PME à l'IA, sur leurs propres dossiers.",
    bioMd: null,
    skills: [],
    languages: [],
    categoryAnswers: CAMILLE_V2.categoryAnswers,
    questionnaireVersion: "v2",
    linkedinUrl: "https://www.linkedin.com/in/camille-durand/",
    websiteUrl: null,
    citySlug: null,
    afficherVille: true,
    departmentCode: "69",
    locationLabel: "Lyon",
    latitude: 45.76,
    longitude: 4.84,
    showOnMap: true,
    photoKind: "reelle",
    photoUrl256: "/api/equipe/photo/jeton/256",
    photoUrl1024: "/api/equipe/photo/jeton/1024",
    photoAlt: "Camille",
    photoConsentAt: C,
    linkedinConsentAt: C,
    publishedAt: C,
    updatedAt: C,
    ...sur,
  }) as MembrePublic;

function tout(mem: MembrePublic) {
  const { fiche, contenu } = ficheDepuisMembre(mem);
  const publique = fichePublique(fiche)!;
  const g = buildGrapheCollaborateur(publique, contenu);
  return { publique, person: g[0] as Record<string, unknown> };
}

describe("alt du portrait", () => {
  it("accord neutre, féminin, masculin", () => {
    expect(altPortrait({ nom: "Camille", accord: "f", ville: "Lyon" } as never)).toBe(
      "Portrait de Camille, collaboratrice Axion-IA.com à Lyon",
    );
    expect(altPortrait({ nom: "Louis", accord: "m", ville: "Lyon" } as never)).toBe(
      "Portrait de Louis, collaborateur Axion-IA.com à Lyon",
    );
    expect(altPortrait({ nom: "Sacha", accord: "n", ville: "Lyon" } as never)).toBe(
      "Portrait de Sacha, de l'équipe Axion-IA.com à Lyon",
    );
  });

  it("la fiche porte « Portrait de … » et non le H1", () => {
    const { publique } = tout(m());
    expect(publique.photo?.alt).toMatch(/^Portrait de Camille, .*Axion-IA\.com/);
    expect(publique.photo?.alt).not.toMatch(/membre|indépendant|depuis 2023|Grenoble/i);
  });

  it("l'alt du héros cite le prénom, le métier, la ville et Axion-IA.com", () => {
    for (const [accord, mot] of [
      ["f", "collaboratrice"],
      ["m", "collaborateur"],
    ] as const) {
      const alt = altPortrait({ nom: "Camille", accord, ville: "Lyon" } as never);
      expect(alt).toContain("Camille");
      expect(alt).toContain(mot);
      expect(alt).toContain("Lyon");
      expect(alt).toContain("Axion-IA.com");
    }
  });

  it("le portrait rendu utilise cet alt", () => {
    const { publique } = tout(m());
    const html = renderToStaticMarkup(
      createElement(PortraitCollaborateur, { fiche: publique, priority: false }),
    );
    expect(html).toContain('alt="Portrait de Camille');
  });
});

// Les collaborateurs du réseau (apporteur) n'ont jamais de LinkedIn public : on teste une autre catégorie.
const ind = { category: "specialiste_ia", categoryAnswers: null, questionnaireVersion: null };
describe("sameAs LinkedIn consenti", () => {
  it("présent avec consentement et profil /in/ valide", () => {
    expect(tout(m(ind)).person.sameAs).toEqual(["https://www.linkedin.com/in/camille-durand/"]);
  });
  it("absent sans consentement", () => {
    expect(tout(m({ ...ind, linkedinConsentAt: null })).person.sameAs).toBeUndefined();
  });
  it.each([
    "https://www.linkedin.com/company/axion",
    "https://www.facebook.com/in/camille",
    "https://evil.com/linkedin.com/in/camille",
    "https://linkedin.com.evil.com/in/camille",
    "http://www.linkedin.com/in/camille",
    "https://www.linkedin.com/in/camille/detail/x",
    "n'importe quoi",
  ])("URL refusée : %s", (u) => {
    expect(tout(m({ ...ind, linkedinUrl: u })).person.sameAs).toBeUndefined();
  });
  it("aucun contenu privé dans le JSON-LD", () => {
    const j = JSON.stringify(tout(m(ind)).person);
    expect(j).not.toMatch(/telephone|email|streetAddress/);
  });
});
