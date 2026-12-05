// Tests Zod du formulaire d'avis collaborateur (/avis/collaborateur/<id>/<jeton>).
import { describe, expect, it } from "vitest";
import {
  avisCollaborateurSchema,
  AVIS_COLLABORATEUR_COMMENT_MIN,
} from "@/lib/schemas/avis-collaborateur-schema";

const valide = {
  rating: "5",
  comment: "x".repeat(60),
  lastName: "Martin",
};

describe("avisCollaborateurSchema", () => {
  it("accepte un avis valide", () => {
    expect(avisCollaborateurSchema.safeParse(valide).success).toBe(true);
  });
  it("60 caractères minimum (59 refusé)", () => {
    expect(AVIS_COLLABORATEUR_COMMENT_MIN).toBe(60);
    expect(avisCollaborateurSchema.safeParse({ ...valide, comment: "x".repeat(59) }).success).toBe(
      false,
    );
  });
  it("note de 1 à 5", () => {
    for (const rating of ["0", "6", "", "abc"]) {
      expect(avisCollaborateurSchema.safeParse({ ...valide, rating }).success).toBe(false);
    }
  });
  it("titre et ville facultatifs, prénom facultatif (repris de l'invitation)", () => {
    const r = avisCollaborateurSchema.parse({ ...valide, title: "", city: "", firstName: "" });
    expect(r.title).toBeUndefined();
    expect(r.city).toBeUndefined();
    expect(r.firstName).toBeUndefined();
  });
  it("le nom est demandé : seule l'initiale est publiée", () => {
    const { lastName: _l, ...sansNom } = valide;
    expect(avisCollaborateurSchema.safeParse(sansNom).success).toBe(false);
  });
  it("l'e-mail et l'entreprise n'existent pas dans ce formulaire", () => {
    expect(Object.keys(avisCollaborateurSchema.shape)).not.toContain("email");
    expect(Object.keys(avisCollaborateurSchema.shape)).not.toContain("companyName");
  });
});
