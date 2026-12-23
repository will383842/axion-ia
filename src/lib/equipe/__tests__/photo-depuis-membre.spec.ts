import { describe, expect, it } from "vitest";

import { ficheDepuisMembre, type MembrePublic } from "../depuis-membre";
import { fichePublique } from "../regles";
import { accordPourPhoto, adressePhoto } from "../photo-adresse";

const CONSENT = new Date("2026-11-01T10:00:00Z");
const JETON = "1a2b3c4d" + "5".repeat(24);

function membre(sur: Partial<MembrePublic> = {}): MembrePublic {
  return {
    slug: "camille-lyon",
    category: "apporteur",
    firstName: "Camille",
    organizationName: null,
    jobTitle: "Collaboratrice Axion-IA.com",
    headline: null,
    bioMd: null,
    skills: [],
    languages: [],
    categoryAnswers: { commun: { presenteeComme: "collaboratrice" } },
    questionnaireVersion: null,
    linkedinUrl: null,
    websiteUrl: null,
    citySlug: "lyon",
    afficherVille: true,
    departmentCode: "69",
    locationLabel: "Lyon",
    latitude: 45.76,
    longitude: 4.84,
    showOnMap: true,
    photoKind: "reelle",
    photoUrl256: `/api/equipe/photo/${JETON}/256`,
    photoUrl1024: `/api/equipe/photo/${JETON}/1024`,
    photoAlt: "Camille",
    photoConsentAt: CONSENT,
    linkedinConsentAt: null,
    publishedAt: CONSENT,
    updatedAt: CONSENT,
    ...sur,
  };
}

describe("ficheDepuisMembre : adresse lisible de la photo", () => {
  it("éteint (par défaut) : l'adresse d'avant, sans `l2`, pour la photo et toutes les variantes", () => {
    const photo = ficheDepuisMembre(membre()).fiche.photo;
    const nom = (l: 640 | 1024 | 256, f: "webp" | "avif") =>
      `/equipe/photo/camille-lyon-collaboratrice-axion-ia-1a2b3c4d-${l}.${f}`;
    expect(photo?.src).toBe(nom(1024, "webp"));
    expect(photo?.variantes?.carre256).toBe(nom(256, "webp"));
    expect(JSON.stringify(photo)).not.toContain("-l2-");
    expect(ficheDepuisMembre(membre(), { logoPhoto: false }).fiche.photo).toEqual(photo);
  });

  it("allumé : adresse hors /api/, 1024 × 1280, variantes remplies, avec `l2`", () => {
    const photo = ficheDepuisMembre(membre(), { logoPhoto: true }).fiche.photo;
    const nom = (l: 640 | 1024 | 256, f: "webp" | "avif") =>
      `/equipe/photo/camille-lyon-collaboratrice-axion-ia-1a2b3c4d-l2-${l}.${f}`;
    expect(photo?.src).toBe(nom(1024, "webp"));
    expect(photo?.largeur).toBe(1024);
    expect(photo?.hauteur).toBe(1280);
    expect(photo?.variantes).toEqual({
      webp: `${nom(640, "webp")} 640w, ${nom(1024, "webp")} 1024w`,
      avif: `${nom(640, "avif")} 640w, ${nom(1024, "avif")} 1024w`,
      // La vignette carrée n'a jamais de logo (affichée en 28, 64 et 200 px, ou recadrée).
      carre256: nom(256, "webp").replace("-l2-", "-"),
      carre256Avif: nom(256, "avif").replace("-l2-", "-"),
    });
  });

  it("la page et la route calculent la même adresse (trois fixtures)", () => {
    for (const [answers, mot] of [
      [{ commun: { presenteeComme: "collaboratrice" } }, "collaboratrice"],
      [{ commun: { presenteeComme: "collaborateur" } }, "collaborateur"],
      [null, "collaborateur"],
    ] as const) {
      const m = membre({ categoryAnswers: answers });
      const attendu = adressePhoto(
        { slug: m.slug, accord: accordPourPhoto(m.categoryAnswers), jeton: JETON },
        1024,
        "webp",
        true,
      );
      expect(ficheDepuisMembre(m, { logoPhoto: true }).fiche.photo?.src).toBe(attendu);
      expect(attendu).toContain(`-${mot}-axion-ia-`);
    }
  });

  it("jeton illisible : ancien chemin, sans variantes", () => {
    const photo = ficheDepuisMembre(membre({ photoUrl1024: "/api/equipe/photo/zz/1024" })).fiche
      .photo;
    expect(photo?.src).toBe("/api/equipe/photo/zz/1024");
    expect(photo?.variantes).toBeUndefined();
  });

  it("les autres catégories gardent l'ancien chemin", () => {
    const photo = ficheDepuisMembre(membre({ category: "specialiste_ia" })).fiche.photo;
    expect(photo?.src).toBe(`/api/equipe/photo/${JETON}/1024`);
    expect(photo?.variantes).toBeUndefined();
    expect(photo?.hauteur).toBe(1024);
  });

  it("sans consentement : aucune photo", () => {
    expect(ficheDepuisMembre(membre({ photoConsentAt: null })).fiche.photo).toBeUndefined();
  });

  it("la fiche publique garde les variantes", () => {
    const { fiche } = ficheDepuisMembre(membre());
    const publique = fichePublique(fiche);
    expect(publique?.photo?.variantes).toEqual(fiche.photo?.variantes);
    expect(publique?.photo?.src).toBe(fiche.photo?.src);
  });
});
