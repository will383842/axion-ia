// Corrections E, point 6 : la phrase que la console écrit dans les règlements est reconnue, par la même
// constante que le générateur.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import {
  PHRASE_PLUSIEURS_CHALLENGES,
  reglementDitPlusieursChallenges,
} from "@/features/apporteurs-reseau/challenge-encart";
import type { VueEncartChallenge } from "@/features/apporteurs-reseau/challenge-donnees";

import { phrasesMemeJournee } from "../challenge/meme-journee";

const PHRASE = "Une même Journée peut compter dans plusieurs challenges.";
const vue = (p: Partial<VueEncartChallenge> = {}) =>
  ({
    vue: {
      titre: "T",
      suspendu: false,
      nonCumulAuReglement: false,
      plusieursChallengesAuReglement: true,
      ...p,
    } as VueEncartChallenge,
    c: null,
  }) as const;

describe("une même Journée dans deux challenges", () => {
  it("le générateur écrit la phrase avec la constante", () => {
    expect(PHRASE_PLUSIEURS_CHALLENGES).toBe(
      "Une même Journée peut compter dans plusieurs challenges",
    );
    const generateur = readFileSync(
      "src/features/apporteurs-reseau/challenge-reglement-genere.ts",
      "utf8",
    );
    expect(generateur).toContain("${PHRASE_PLUSIEURS_CHALLENGES}, mais une seule fois");
    expect(
      reglementDitPlusieursChallenges(`X. ${PHRASE_PLUSIEURS_CHALLENGES}, mais une seule fois.`),
    ).toBe(true);
    expect(reglementDitPlusieursChallenges("Rien.")).toBe(false);
    expect(reglementDitPlusieursChallenges(undefined)).toBe(false);
  });

  it("tous les règlements ouverts le disent : la phrase", () => {
    expect(phrasesMemeJournee([vue(), vue()])).toEqual([PHRASE]);
  });

  it("les primes qui se cumulent gardent leur phrase", () => {
    expect(
      phrasesMemeJournee([vue({ cumulAuReglement: true }), vue({ cumulAuReglement: true })]),
    ).toEqual(["Les primes de ces challenges se cumulent."]);
  });

  it("règlement muet, clauses contraires ou challenge seul : aucune phrase", () => {
    const muet = vue({ plusieursChallengesAuReglement: false as never });
    expect(phrasesMemeJournee([vue(), muet])).toEqual([]);
    expect(phrasesMemeJournee([vue(), vue({ nonCumulAuReglement: true })])).toEqual([]);
    expect(phrasesMemeJournee([vue()])).toEqual([]);
    const reserve = phrasesMemeJournee([vue(), vue({ reserve: true } as never)]);
    expect(reserve.join(" ")).not.toContain("plusieurs challenges");
  });
});
