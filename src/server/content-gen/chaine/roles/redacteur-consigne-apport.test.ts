import { describe, expect, it } from "vitest";
import { MOTS_MIN_ANGLE } from "../../porte-qualite/criteres/apport";
import { PROMPT_REDACTEUR_SYSTEME } from "./redacteur";

describe("consigne B07 du rédacteur : apport C", () => {
  it("dit la règle jugée par le critère, avec le même nombre de mots", () => {
    const m = PROMPT_REDACTEUR_SYSTEME.match(
      /L'apport C tient dans une phrase d'au moins (\d+) mots qui nomme le point français et dit ce qu'il change\./,
    );
    expect(m).not.toBeNull();
    expect(Number(m?.[1])).toBe(MOTS_MIN_ANGLE);
  });
});
