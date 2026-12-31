// Tests Zod du formulaire de dépôt d'avis (/avis/deposer).
// Emplacement imposé par `pnpm zod:check` (tests/schemas/<schema>.test.ts).

import { describe, it, expect } from "vitest";
import {
  reviewSubmissionSchema,
  reviewInvitationSchema,
  deriveLastInitial,
  REVIEW_COMMENT_MIN,
} from "@/lib/schemas/review-submission-schema";

const validInput = {
  firstName: "Marie",
  lastName: "Dupont",
  email: "marie@example.com",
  rating: "5",
  offre: "audit",
  experienceMois: "3",
  // L'an dernier : « mars » reste dans le passé même quand l'essai tourne en janvier.
  experienceAnnee: String(new Date().getUTCFullYear() - 1),
  comment: "x".repeat(REVIEW_COMMENT_MIN),
  photoKind: "portrait",
};

describe("reviewSubmissionSchema", () => {
  it("accepte un avis valide", () => {
    expect(reviewSubmissionSchema.safeParse(validInput).success).toBe(true);
  });

  it("refuse un commentaire trop court (anti-thin)", () => {
    expect(reviewSubmissionSchema.safeParse({ ...validInput, comment: "trop court" }).success).toBe(
      false,
    );
  });

  it("refuse une note hors [1,5]", () => {
    expect(reviewSubmissionSchema.safeParse({ ...validInput, rating: "0" }).success).toBe(false);
    expect(reviewSubmissionSchema.safeParse({ ...validInput, rating: "6" }).success).toBe(false);
  });

  it("refuse un email invalide", () => {
    expect(reviewSubmissionSchema.safeParse({ ...validInput, email: "nope" }).success).toBe(false);
  });

  it("L4 : 60 caractères minimum (59 refusé, 60 accepté)", () => {
    expect(REVIEW_COMMENT_MIN).toBe(60);
    expect(
      reviewSubmissionSchema.safeParse({ ...validInput, comment: "x".repeat(59) }).success,
    ).toBe(false);
    expect(
      reviewSubmissionSchema.safeParse({ ...validInput, comment: "x".repeat(60) }).success,
    ).toBe(true);
  });

  it("L4 : la prestation est obligatoire et doit être l'une des 7 offres", () => {
    for (const offre of ["journee_ia", "transformation", "formation", "implementation"]) {
      expect(reviewSubmissionSchema.safeParse({ ...validInput, offre }).success).toBe(true);
    }
    expect(reviewSubmissionSchema.safeParse({ ...validInput, offre: "inconnue" }).success).toBe(
      false,
    );
    const { offre: _o, ...sansOffre } = validInput;
    expect(reviewSubmissionSchema.safeParse(sansOffre).success).toBe(false);
  });

  it("L4 : mois et année de la prestation obligatoires, jamais dans le futur", () => {
    const { experienceMois: _m, ...sansMois } = validInput;
    expect(reviewSubmissionSchema.safeParse(sansMois).success).toBe(false);
    expect(reviewSubmissionSchema.safeParse({ ...validInput, experienceMois: "13" }).success).toBe(
      false,
    );
    // Borne : le mois en cours (UTC, comme le schéma) est accepté.
    const maintenant = new Date();
    expect(
      reviewSubmissionSchema.safeParse({
        ...validInput,
        experienceMois: String(maintenant.getUTCMonth() + 1),
        experienceAnnee: String(maintenant.getUTCFullYear()),
      }).success,
    ).toBe(true);
    const futur = maintenant.getUTCFullYear() + 1;
    expect(
      reviewSubmissionSchema.safeParse({ ...validInput, experienceAnnee: String(futur) }).success,
    ).toBe(false);
  });

  it("L4 : le nom de l'entreprise n'est montré qu'avec l'accord de l'auteur (défaut : non)", () => {
    expect(reviewSubmissionSchema.parse(validInput).entrepriseAffichee).toBe(false);
    expect(
      reviewSubmissionSchema.parse({ ...validInput, entrepriseAffichee: "on" }).entrepriseAffichee,
    ).toBe(true);
  });

  it("L4 : fonction et taille d'entreprise facultatives, taille dans la liste fermée", () => {
    expect(
      reviewSubmissionSchema.safeParse({
        ...validInput,
        authorRole: "Directrice",
        companySize: "10_49",
      }).success,
    ).toBe(true);
    expect(reviewSubmissionSchema.safeParse({ ...validInput, companySize: "12" }).success).toBe(
      false,
    );
  });

  it("L4 : le schéma d'une invitation ne demande pas l'e-mail", () => {
    const { email: _e, ...sansEmail } = validInput;
    expect(reviewSubmissionSchema.safeParse(sansEmail).success).toBe(false);
    expect(reviewInvitationSchema.safeParse(sansEmail).success).toBe(true);
  });

  it("normalise photoKind (défaut portrait)", () => {
    expect(reviewSubmissionSchema.parse({ ...validInput, photoKind: "" }).photoKind).toBe(
      "portrait",
    );
    expect(reviewSubmissionSchema.parse({ ...validInput, photoKind: "logo" }).photoKind).toBe(
      "logo",
    );
  });
});

describe("deriveLastInitial", () => {
  it("dérive l'initiale majuscule + point", () => {
    expect(deriveLastInitial("Dupont")).toBe("D.");
    expect(deriveLastInitial("  martin ")).toBe("M.");
  });
});
