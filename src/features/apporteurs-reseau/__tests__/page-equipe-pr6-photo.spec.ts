/**
 * @vitest-environment node
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { photoAffichable } from "@/lib/equipe/photo-publique";
import { pageEquipeDepuisLigne } from "../page-equipe-console";
import {
  CRITERES_PHOTO,
  MESSAGE_PHOTO_A_VALIDER,
  MOTIFS_REFUS_PHOTO,
  estMotifRefusPhoto,
  photoBloquePublication,
  texteMotifRefusPhoto,
} from "../page-equipe-regles";

describe("motifs de refus : tirés de CRITERES_PHOTO", () => {
  it("un motif par critère, plus « autre », et rien d'autre", () => {
    expect(MOTIFS_REFUS_PHOTO).toEqual([...CRITERES_PHOTO.map((c) => c.id), "autre"]);
    for (const m of MOTIFS_REFUS_PHOTO) expect(m.length).toBeLessThanOrEqual(40);
  });
  it("refuse tout motif hors liste", () => {
    for (const v of ["", "floue ", "Nette", null, undefined, 4, {}]) {
      expect(estMotifRefusPhoto(v)).toBe(false);
    }
    expect(estMotifRefusPhoto("nette")).toBe(true);
  });
  it("rend la phrase du critère, ou un texte générique", () => {
    expect(texteMotifRefusPhoto("nette")).toBe("La photo est nette et bien éclairée.");
    expect(texteMotifRefusPhoto("autre")).toBe("La photo ne convient pas pour la page.");
  });
});

describe("publication : photo validée exigée pour une fiche d'apporteur", () => {
  it("bloque une fiche liée sans photo validée", () => {
    expect(photoBloquePublication({ apporteurReseauId: "a", photoValideeAt: null })).toBe(true);
    expect(photoBloquePublication({ apporteurReseauId: "a", photoValideeAt: undefined })).toBe(
      true,
    );
  });
  it("laisse passer une fiche liée dont la photo est validée, et toute fiche ordinaire", () => {
    expect(photoBloquePublication({ apporteurReseauId: "a", photoValideeAt: new Date() })).toBe(
      false,
    );
    expect(photoBloquePublication({ apporteurReseauId: null, photoValideeAt: null })).toBe(false);
    expect(photoBloquePublication({ apporteurReseauId: undefined, photoValideeAt: null })).toBe(
      false,
    );
  });
  it("le message dit quoi faire", () => {
    expect(MESSAGE_PHOTO_A_VALIDER).toMatch(/Photo validée/);
  });
});

describe("affichage public de la photo", () => {
  const base = {
    status: "publie",
    photoKind: "reelle",
    photoConsentAt: new Date(),
    erasureRequestedAt: null,
    photoUrl256: "/a",
    photoUrl1024: "/b",
  };
  it("fiche d'apporteur : seulement après validation (photo remplacée = masquée jusqu'à validation)", () => {
    expect(photoAffichable({ ...base, apporteurReseauId: "a", photoValideeAt: null })).toBe(false);
    expect(photoAffichable({ ...base, apporteurReseauId: "a", photoValideeAt: new Date() })).toBe(
      true,
    );
  });
  it("fiche ordinaire : règle inchangée", () => {
    expect(photoAffichable(base)).toBe(true);
    expect(photoAffichable({ ...base, apporteurReseauId: null, photoValideeAt: null })).toBe(true);
  });
});

describe("bloc « Page équipe » de la fiche apporteur", () => {
  const ligne = {
    id: "m1",
    slug: "claire-69",
    status: "a_valider",
    photoEtat: "a_valider",
    photoRefusMotif: null,
    pageClauseAccordAt: new Date("2026-12-01T10:00:00Z"),
    publicationConsentAt: null,
    withdrawnAt: null,
    withdrawnBy: null,
  };
  it("la console porte la date ET la version de la clause confirmée", () => {
    const p = pageEquipeDepuisLigne({ ...ligne, pageClauseAccordVersion: "clause-page-equipe-v1" });
    expect(p.accordLe).toEqual(new Date("2026-12-01T10:00:00Z"));
    expect(p.accordVersion).toBe("clause-page-equipe-v1");
    expect(pageEquipeDepuisLigne(ligne).accordVersion).toBeNull();
  });
  it("aucune fiche : aucune page", () => {
    expect(pageEquipeDepuisLigne(null).etat).toBe("aucune");
  });
  it("états de la page", () => {
    expect(pageEquipeDepuisLigne(ligne).etat).toBe("en_relecture");
    expect(pageEquipeDepuisLigne({ ...ligne, status: "publie" }).etat).toBe("en_ligne");
    expect(pageEquipeDepuisLigne({ ...ligne, status: "retire" }).etat).toBe("retiree");
    expect(pageEquipeDepuisLigne({ ...ligne, status: "brouillon" }).etat).toBe("brouillon");
  });
  it("motif de refus rendu en phrase, seulement tant que la photo est à refaire", () => {
    const a = pageEquipeDepuisLigne({ ...ligne, photoEtat: "a_refaire", photoRefusMotif: "floue" });
    expect(a.photo).toBe("a_refaire");
    expect(a.motifPhoto).toBe(texteMotifRefusPhoto("floue"));
    const b = pageEquipeDepuisLigne({ ...ligne, photoEtat: "validee", photoRefusMotif: "floue" });
    expect(b.motifPhoto).toBeNull();
  });
  it("ne porte aucun nom, aucune adresse", () => {
    const p = pageEquipeDepuisLigne({
      ...ligne,
      status: "retire",
      withdrawnAt: new Date(),
      withdrawnBy: "fin_contrat",
    });
    expect(Object.keys(p).sort()).toEqual(
      [
        "accordLe",
        "accordVersion",
        "etat",
        "membreId",
        "motifPhoto",
        "photo",
        "photoAffichee",
        "photoVue",
        "retireLe",
        "retirePar",
        "slug",
      ].sort(),
    );
  });
});
