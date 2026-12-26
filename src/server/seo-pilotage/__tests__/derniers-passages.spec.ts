/**
 * Défaut 537 : « Contrôle du plan du site » affiché en échec depuis le 23/12 alors qu'il passait. La file
 * oublie une réussite en quelques heures et garde un échec 7 jours : l'échec ancien réapparaissait.
 */
import { describe, expect, it } from "vitest";

import {
  CLE_DERNIERS_PASSAGES,
  noterDernierPassage,
  travauxDepuisPassages,
} from "../derniers-passages";
import { passagesDepuisTravaux, type TravailFile } from "../ecran/aujourdhui-lecture";

function redisMemoire() {
  const h: Record<string, string> = {};
  return {
    h,
    hset: async (cle: string, champ: string, valeur: string) => {
      expect(cle).toBe(CLE_DERNIERS_PASSAGES);
      h[champ] = valeur;
    },
  };
}
const ECHEC: TravailFile = {
  name: "coherence-plan",
  finishedOn: Date.parse("2026-12-23T03:40:00Z"),
  failedReason: "job started more than allowable limit",
};
const dernier = (gardes: TravailFile[], echecs = [ECHEC]) =>
  passagesDepuisTravaux(gardes, echecs).find((t) => t.cle === "coherence-plan")?.dernier;

describe("dernier passage gardé hors de la file", () => {
  it("un passage réussi depuis remplace l'échec, même oublié par la file", async () => {
    const r = redisMemoire();
    expect(dernier([])?.issue).toBe("echec");
    await noterDernierPassage(
      r,
      "coherence-plan",
      { issue: "fait" },
      new Date("2026-12-25T01:30:00Z"),
    );
    expect(dernier(travauxDepuisPassages(r.h))).toEqual({
      quand: "2026-12-25T01:30:00.000Z",
      issue: "fait",
      motif: null,
    });
  });

  it("un échec plus récent que la dernière réussite reste affiché", async () => {
    const r = redisMemoire();
    await noterDernierPassage(
      r,
      "coherence-plan",
      { issue: "fait" },
      new Date("2026-12-22T01:30:00Z"),
    );
    expect(dernier(travauxDepuisPassages(r.h))?.issue).toBe("echec");
  });

  it("« déjà fait aujourd'hui » se lit comme fait ; un autre saut reste un saut", async () => {
    const r = redisMemoire();
    const quand = new Date("2026-12-25T05:12:00Z");
    const sauter = (motif: string) =>
      noterDernierPassage(r, "coherence-plan", { issue: "saute", motif } as never, quand);
    await sauter("deja_fait");
    expect(dernier(travauxDepuisPassages(r.h))?.issue).toBe("fait");
    await sauter("plan_illisible");
    expect(dernier(travauxDepuisPassages(r.h))).toMatchObject({
      issue: "saute",
      motif: "plan_illisible",
    });
  });

  it("un passage interrompu garde son nombre de pages", async () => {
    const r = redisMemoire();
    await noterDernierPassage(
      r,
      "coherence-plan",
      { issue: "fait", interrompuApres: 420 } as never,
      new Date("2026-12-25T05:12:00Z"),
    );
    expect(dernier(travauxDepuisPassages(r.h))?.interrompuApres).toBe(420);
  });

  it("valeur illisible ou hash absent : ignorés, jamais une réussite inventée", () => {
    expect(travauxDepuisPassages(null)).toEqual([]);
    expect(travauxDepuisPassages({ a: "{", b: "null", c: '{"issue":"fait"}' })).toEqual([]);
  });
});
