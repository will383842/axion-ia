import { describe, expect, it } from "vitest";

import {
  NOM_PHOTO,
  accordPourPhoto,
  adressePhoto,
  adressePhotoAncienne,
  analyserNomPhoto,
  motPhoto,
  versionPhoto,
} from "../photo-adresse";

const JETON = "1a2b3c4d" + "0".repeat(24);

describe("photo-adresse", () => {
  it("motPhoto : f → collaboratrice, sinon collaborateur", () => {
    expect(motPhoto("f")).toBe("collaboratrice");
    expect(motPhoto("m")).toBe("collaborateur");
    expect(motPhoto("n")).toBe("collaborateur");
  });

  it("versionPhoto : les 8 premiers caractères du jeton", () => {
    expect(versionPhoto(JETON)).toBe("1a2b3c4d");
  });

  it("adressePhoto allumé : adresse lisible hors /api/, avec `l2`", () => {
    expect(
      adressePhoto({ slug: "camille-lyon", accord: "f", jeton: JETON }, 1024, "webp", true),
    ).toBe("/equipe/photo/camille-lyon-collaboratrice-axion-ia-1a2b3c4d-l2-1024.webp");
    expect(adressePhoto({ slug: "paul-rhone", accord: "m", jeton: JETON }, 640, "avif", true)).toBe(
      "/equipe/photo/paul-rhone-collaborateur-axion-ia-1a2b3c4d-l2-640.avif",
    );
  });

  it("adressePhoto éteint (ou état absent) : l'adresse d'avant, sans `l2`", () => {
    const e = { slug: "camille-lyon", accord: "f" as const, jeton: JETON };
    const avant = "/equipe/photo/camille-lyon-collaboratrice-axion-ia-1a2b3c4d-1024.webp";
    expect(adressePhoto(e, 1024, "webp", false)).toBe(avant);
    expect(adressePhoto(e, 1024, "webp")).toBe(avant);
    expect(adressePhotoAncienne(e, 1024, "webp")).toBe(avant);
  });

  it("aller-retour adressePhoto / analyserNomPhoto", () => {
    for (const accord of ["f", "m", "n"] as const) {
      for (const largeur of [1024, 640, 256] as const) {
        for (const format of ["avif", "webp"] as const) {
          const adresse = adressePhoto(
            { slug: "marie-nantes-2", accord, jeton: JETON },
            largeur,
            format,
            true,
          );
          const nom = adresse.replace("/equipe/photo/", "");
          expect(analyserNomPhoto(nom)).toEqual({
            slug: "marie-nantes-2",
            mot: motPhoto(accord),
            version: "1a2b3c4d",
            largeur,
            format,
            // La vignette carrée 256 n'a jamais de logo.
            logo: largeur !== 256,
          });
        }
      }
    }
  });

  it.each([
    "../x-collaboratrice-axion-ia-1a2b3c4d-1024.webp",
    "Camille-lyon-collaboratrice-axion-ia-1a2b3c4d-1024.webp",
    "camille-lyon-collaboratrice-axion-ia-1A2B3C4D-1024.webp",
    "camille-lyon-collaboratrice-axion-ia-1a2b3c4d-512.webp",
    "camille-lyon-collaboratrice-axion-ia-1a2b3c4d-1024.png",
    "camille-lyon-employee-axion-ia-1a2b3c4d-1024.webp",
    "camille--lyon-collaboratrice-axion-ia-1a2b3c4d-1024.webp",
    "camille-lyon-collaboratrice-axion-ia-1a2b3c4d-1024.webp/..",
    "",
  ])("nom refusé : %s", (nom) => {
    expect(analyserNomPhoto(nom)).toBeNull();
  });

  it("le nom produit cite le prénom (slug), le métier, la ville et Axion-IA.com", () => {
    const f = adressePhoto({ slug: "camille-lyon", accord: "f", jeton: JETON }, 1024, "webp", true);
    expect(f).toContain("camille-lyon-collaboratrice-axion-ia-");
    const m = adressePhoto({ slug: "louis-lyon", accord: "m", jeton: JETON }, 1024, "webp");
    expect(m).toContain("louis-lyon-collaborateur-axion-ia-");
    expect(f).toContain("-l2-");
  });

  it("l'ancienne forme est reconnue comme sans logo, la nouvelle comme avec", () => {
    const e = { slug: "camille-lyon", accord: "f" as const, jeton: JETON };
    const ancien = adressePhotoAncienne(e, 640, "avif").replace("/equipe/photo/", "");
    expect(ancien).not.toContain("-l2-");
    expect(analyserNomPhoto(ancien)?.logo).toBe(false);
    expect(
      analyserNomPhoto(adressePhoto(e, 640, "avif", true).replace("/equipe/photo/", ""))?.logo,
    ).toBe(true);
  });

  it("NOM_PHOTO est ancrée", () => {
    expect(NOM_PHOTO.source.startsWith("^")).toBe(true);
    expect(NOM_PHOTO.source.endsWith("$")).toBe(true);
  });

  it("accordPourPhoto : lit commun.presenteeComme, sinon n", () => {
    expect(accordPourPhoto({ commun: { presenteeComme: "collaboratrice" } })).toBe("f");
    expect(accordPourPhoto({ commun: { presenteeComme: "collaborateur" } })).toBe("m");
    expect(accordPourPhoto({ commun: {} })).toBe("n");
    expect(accordPourPhoto({ commun: { presenteeComme: "autre" } })).toBe("n");
    expect(accordPourPhoto(null)).toBe("n");
    expect(accordPourPhoto("texte")).toBe("n");
  });
});
