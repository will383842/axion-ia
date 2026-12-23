import { describe, expect, it } from "vitest";
import { visibiliteGoogle } from "../visibilite-google";
import type { MembreIndexable } from "../indexabilite";

const LONG = "x".repeat(300);

function membre(
  surcharge: Partial<
    MembreIndexable & { apporteurReseauId: string | null; photoValideeAt: Date | null }
  > = {},
) {
  return {
    category: "developpeur",
    questionnaireVersion: "v1",
    photoKind: "reelle",
    photoConsentAt: new Date("2026-11-01T10:00:00Z"),
    photoUrl256: "/equipe/photo-256.webp",
    bioMd: LONG,
    skills: ["a", "b", "c"],
    languages: ["français", "anglais"],
    categoryAnswers: null,
    linkedinUrl: null,
    linkedinConsentAt: null,
    websiteUrl: null,
    apporteurReseauId: null,
    photoValideeAt: null,
    ...surcharge,
  };
}

describe("visibiliteGoogle", () => {
  it("fiche complète, adresse valide : visible, aucune raison", () => {
    expect(visibiliteGoogle(membre(), { adresseValide: true })).toEqual({
      visible: true,
      raisons: [],
    });
  });

  it("fiche d'apporteur dont la photo est validée : visible", () => {
    const r = visibiliteGoogle(
      membre({ apporteurReseauId: "app-1", photoValideeAt: new Date("2026-12-01T10:00:00Z") }),
      { adresseValide: true },
    );
    expect(r.visible).toBe(true);
  });

  it("photo d'apporteur non validée : non, et la raison de la photo est dite", () => {
    const r = visibiliteGoogle(membre({ apporteurReseauId: "app-1", photoValideeAt: null }), {
      adresseValide: true,
    });
    expect(r.visible).toBe(false);
    expect(r.raisons).toContain("la photo n'est pas encore validée : la page sortirait sans photo");
  });

  it("adresse invalide : non, et la raison de l'adresse est dite", () => {
    const r = visibiliteGoogle(membre(), { adresseValide: false });
    expect(r.visible).toBe(false);
    expect(r.raisons).toContain("l'adresse de la page n'est pas valide : la page serait en erreur");
  });

  it("deux éléments propres seulement : oui (jamais cachée), « il manque … » reste dit", () => {
    const r = visibiliteGoogle(membre({ skills: [] }), {
      adresseValide: true,
    });
    expect(r.visible).toBe(true);
    expect(r.raisons).toHaveLength(1);
    expect(r.raisons[0]).toMatch(/^il manque 1 élément propre à la personne/);
  });

  it("cumule les raisons", () => {
    const r = visibiliteGoogle(
      membre({ skills: [], languages: ["français"], apporteurReseauId: "app-1" }),
      { adresseValide: false },
    );
    expect(r.visible).toBe(false);
    expect(r.raisons.length).toBe(3);
  });

  it("le paramètre scoreDoublon est accepté et ne calcule rien ici", () => {
    expect(visibiliteGoogle(membre(), { adresseValide: true, scoreDoublon: 0.99 }).visible).toBe(
      true,
    );
  });
});
