import { describe, expect, it } from "vitest";
import { CAMILLE_V2 } from "../__fixtures__/camille-v2";
import { ficheDepuisMembre, type MembrePublic } from "../depuis-membre";
import { metaBesoinVilleV3 } from "../titre-meta-v3";
import { titreFiche } from "../reponse-courte";
import { fichePublique } from "../regles";

const f = (accord: "f" | "m" | "n", ville?: string, departement?: string) => ({
  nom: "Camille",
  accord,
  ...(ville ? { ville } : {}),
  ...(departement ? { departement } : {}),
});

const D = new Date("2026-11-01T10:00:00Z");
const JETON = "1a2b3c4d" + "5".repeat(24);

function membre(sur: Partial<MembrePublic> = {}): MembrePublic {
  return {
    slug: "camille-lyon",
    category: "apporteur",
    firstName: "Camille",
    organizationName: null,
    jobTitle: CAMILLE_V2.jobTitle,
    headline: "Réponse historique à ne pas reprendre.",
    bioMd: CAMILLE_V2.bioMd,
    skills: [],
    languages: [],
    categoryAnswers: CAMILLE_V2.categoryAnswers,
    questionnaireVersion: "v2",
    linkedinUrl: null,
    websiteUrl: null,
    citySlug: "lyon",
    afficherVille: true,
    departmentCode: "69",
    locationLabel: "Lyon",
    latitude: null,
    longitude: null,
    showOnMap: true,
    photoKind: "reelle",
    photoUrl256: `/api/equipe/photo/${JETON}/256`,
    photoUrl1024: `/api/equipe/photo/${JETON}/1024`,
    photoAlt: "Texte saisi par la personne",
    photoConsentAt: D,
    linkedinConsentAt: null,
    publishedAt: D,
    updatedAt: D,
    ...sur,
  };
}

describe("titreFiche dans ficheDepuisMembre (v2)", () => {
  it("photo.alt = « Portrait de » + titreFiche (photoAlt ignoré), reponseQui = réponse courte", () => {
    const { fiche, contenu } = ficheDepuisMembre(membre());
    const pub = fichePublique(fiche)!;
    expect(titreFiche(pub)).toBe("Camille, collaboratrice Axion-IA.com à Lyon");
    expect(pub.photo?.alt).toBe("Portrait de Camille, collaboratrice Axion-IA.com à Lyon");
    expect(pub.reponseQui).toBe(fiche.reponseQui);
    expect(pub.reponseQui.startsWith("Camille accompagne les dirigeants de TPE et de PME")).toBe(
      true,
    );
    // GAB-10a : la méta est propre à la page (≤ 155), plus la réponse courte.
    expect(contenu.metaDescription).toBe(metaBesoinVilleV3({ ...pub, fonction: "" }));
  });
  it("ville masquée : l'alt dit le département", () => {
    const { fiche } = ficheDepuisMembre(membre({ afficherVille: false }));
    expect(fichePublique(fiche)!.photo?.alt).toBe(
      "Portrait de Camille, collaboratrice Axion-IA.com dans le Rhône",
    );
  });
  it("fiche v1 : alt et réponse inchangés", () => {
    const { fiche } = ficheDepuisMembre(membre({ questionnaireVersion: null }));
    expect(fiche.reponseQui).toBe("Réponse historique à ne pas reprendre.");
    expect(fichePublique(fiche)!.photo?.alt).toBe("Texte saisi par la personne");
  });
});

describe("titreFiche", () => {
  it("f, m, n avec ville", () => {
    expect(titreFiche(f("f", "Lyon", "69"))).toBe("Camille, collaboratrice Axion-IA.com à Lyon");
    expect(titreFiche(f("m", "Lyon", "69"))).toBe("Camille, collaborateur Axion-IA.com à Lyon");
    expect(titreFiche(f("n", "Lyon", "69"))).toBe("Camille, de l'équipe Axion-IA.com à Lyon");
  });
  it("ville masquée : département ; rien si inconnu", () => {
    expect(titreFiche(f("f", undefined, "69"))).toBe(
      "Camille, collaboratrice Axion-IA.com dans le Rhône",
    );
    expect(titreFiche(f("n", undefined, "69"))).toBe(
      "Camille, de l'équipe Axion-IA.com dans le Rhône",
    );
    expect(titreFiche(f("m"))).toBe("Camille, collaborateur Axion-IA.com");
  });
});
