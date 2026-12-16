/**
 * @vitest-environment node
 */
import { describe, expect, it } from "vitest";
import {
  aAccordPageV2,
  aAccordPublicationPourInformer,
} from "@/features/apporteurs-reseau/page-equipe-regles";

describe("accord de publication pour l'information sur les demandes : v2 OU v3", () => {
  it("accepte la v2 et la v3", () => {
    expect(
      aAccordPublicationPourInformer({
        publicationConsentVersion: "team-publication-apporteur-v2",
      }),
    ).toBe(true);
    expect(
      aAccordPublicationPourInformer({
        publicationConsentVersion: "team-publication-apporteur-v3",
      }),
    ).toBe(true);
  });
  it("refuse v1, vide, absent", () => {
    for (const v of ["team-publication-apporteur-v1", "", null, undefined]) {
      expect(aAccordPublicationPourInformer({ publicationConsentVersion: v })).toBe(false);
    }
  });
  it("aAccordPageV2 reste strictement v2", () => {
    expect(aAccordPageV2({ publicationConsentVersion: "team-publication-apporteur-v3" })).toBe(
      false,
    );
  });
});
