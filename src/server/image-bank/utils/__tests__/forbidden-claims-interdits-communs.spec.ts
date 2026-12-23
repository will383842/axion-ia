/**
 * AUD-L2 / L2b : la garde de la banque d'images applique la liste commune des interdits.
 * Cas placés ici pour respecter l'isolation du module image-bank (§ 7.1).
 */
import { describe, expect, it } from "vitest";
import { REFUSES, SAINES } from "@/lib/contenu/__tests__/interdits-phrases.fixtures";
import { extraitRefuseImage } from "../forbidden-claims";

describe("image : chaque exemple interdit est refusé", () => {
  for (const [, phrase] of REFUSES) {
    it(phrase, () => {
      expect(extraitRefuseImage("alt", {}, phrase)).not.toBeNull();
    });
  }
});

describe("image : les phrases saines passent", () => {
  for (const phrase of SAINES) {
    it(phrase, () => {
      expect(extraitRefuseImage("alt", {}, phrase)).toBeNull();
    });
  }
});

describe("image : anciens slogans refusés", () => {
  it("image", () => {
    const slogan = "Axion-IA.com, le cabinet IA opérationnel.";
    expect(extraitRefuseImage("alt", {}, slogan)).not.toBeNull();
  });
});

describe("galerie : la phrase du site reste permise", () => {
  it("image", () => {
    const phrase = "Vous entendez parler de l'IA partout, sans savoir par où commencer ?";
    expect(extraitRefuseImage("description", {}, phrase)).toBeNull();
  });
});
