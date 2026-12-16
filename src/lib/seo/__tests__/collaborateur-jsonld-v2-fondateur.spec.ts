import { describe, expect, it } from "vitest";
import { FOUNDER, FOUNDER_PERSON_ID } from "@/lib/brand";
import { CAMILLE_V2 } from "@/lib/equipe/__fixtures__/camille-v2";
import { ficheDepuisMembre, type MembrePublic } from "@/lib/equipe/depuis-membre";
import { buildGrapheCollaborateur } from "@/lib/seo/collaborateur-jsonld";

const D = new Date("2026-11-01T10:00:00Z");

function membreV2(): MembrePublic {
  const f = CAMILLE_V2;
  return {
    slug: "camille-lyon",
    category: "apporteur",
    firstName: f.prenom,
    organizationName: null,
    jobTitle: f.jobTitle,
    headline: null,
    bioMd: f.bioMd,
    skills: [],
    languages: [...f.languages],
    categoryAnswers: f.categoryAnswers,
    questionnaireVersion: "v2",
    linkedinUrl: null,
    websiteUrl: null,
    citySlug: "lyon",
    afficherVille: true,
    departmentCode: f.departementCode,
    locationLabel: f.ville,
    latitude: null,
    longitude: null,
    showOnMap: true,
    photoKind: "avatar",
    photoUrl256: null,
    photoUrl1024: null,
    photoAlt: null,
    photoConsentAt: null,
    linkedinConsentAt: null,
    publishedAt: D,
    updatedAt: D,
  };
}

describe("graphe d'une fiche v2 : la carte « Qui dirige » ne dédouble pas Williams (GAB-6)", () => {
  const resolu = ficheDepuisMembre(membreV2());
  const publique = resolu?.fiche;
  it("aucun nœud Person au nom du fondateur, aucun nœud à son @id", () => {
    expect(publique).toBeDefined();
    const graphe = buildGrapheCollaborateur(publique as never, resolu?.contenu as never, {
      indexable: true,
    }) as ReadonlyArray<Record<string, unknown>>;
    const personnes = graphe.filter((n) => n["@type"] === "Person");
    for (const p of personnes) expect(p.name).not.toBe(FOUNDER.fullName);
    expect(graphe.filter((n) => n["@id"] === FOUNDER_PERSON_ID)).toEqual([]);
    expect(JSON.stringify(graphe)).not.toContain("home-founder-william");
    expect(JSON.stringify(graphe)).not.toContain("axion-ia-williams-jullin-fondateur-portrait");
    expect(JSON.stringify(graphe)).not.toContain(FOUNDER.linkedin);
  });
});
