import { describe, expect, it } from "vitest";
import { compterActualites } from "../utilite-dirigeant";

const debut = new Date("2026-12-19T00:00:00.000Z");
const ligne = (createdAt: Date, inputPayload: unknown) => ({ createdAt, inputPayload });
const apres = new Date("2026-12-19T08:00:00.000Z");
const hier = new Date("2026-12-18T23:59:59.999Z");

describe("compterActualites", () => {
  it("aucune ligne : 0 et 0", () => {
    expect(compterActualites([], debut)).toEqual({ jour: 0, semaine: 0 });
  });

  it("payload null : la ligne est comptée", () => {
    expect(compterActualites([ligne(apres, null)], debut)).toEqual({ jour: 1, semaine: 1 });
  });

  it("payload tableau : la ligne est comptée", () => {
    expect(compterActualites([ligne(apres, ["refreshArticleId"])], debut)).toEqual({
      jour: 1,
      semaine: 1,
    });
  });

  it("refreshArticleId vide : compté", () => {
    expect(compterActualites([ligne(apres, { refreshArticleId: "" })], debut)).toEqual({
      jour: 1,
      semaine: 1,
    });
  });

  it("refreshArticleId rempli : exclu du jour et de la semaine", () => {
    expect(compterActualites([ligne(apres, { refreshArticleId: "art-1" })], debut)).toEqual({
      jour: 0,
      semaine: 0,
    });
  });

  it("début de jour exact : compté dans le jour ; une milliseconde avant : semaine seulement", () => {
    expect(
      compterActualites([ligne(new Date(debut.getTime()), {}), ligne(hier, {})], debut),
    ).toEqual({ jour: 1, semaine: 2 });
  });
});
