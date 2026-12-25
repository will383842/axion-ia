import { describe, expect, it, vi } from "vitest";
import { construireHoraire, lireHoraire } from "../horaire";

const maintenant = new Date("2026-12-23T05:00:00.000Z");
const point = (heure: string, partiel = false) => ({ heure, clics: 1, impressions: 10, partiel });
const valeur = {
  calculeLe: "2026-12-23T04:13:00.000Z",
  points: [point("2026-12-22T10:00:00-08:00"), point("2026-12-22T11:00:00-08:00", true)],
};

describe("courbe horaire et mises en ligne (P-gsc-4)", () => {
  it("place chaque mise en ligne dans la fenêtre, une fois par version", () => {
    const v = construireHoraire(
      valeur,
      [
        { sha: "abcdef1234", creeLe: new Date("2026-12-22T18:30:00Z"), prs: [12] },
        { sha: "abcdef1234", creeLe: new Date("2026-12-22T18:40:00Z"), prs: [12] },
        { sha: "0000000000", creeLe: new Date("2026-12-01T00:00:00Z"), prs: [] },
      ],
      maintenant,
    );
    expect(v?.points).toHaveLength(2);
    expect(v?.misesEnLigne).toEqual([
      { sha: "abcdef1", le: "2026-12-22T18:30:00.000Z", prs: [12] },
    ]);
  });

  it("aucun relevé, relevé illisible ou vieux de plus de 24 h : rien", () => {
    expect(construireHoraire(null, [], maintenant)).toBeNull();
    expect(construireHoraire({ points: "x" }, [], maintenant)).toBeNull();
    expect(
      construireHoraire({ ...valeur, calculeLe: "2026-12-21T00:00:00.000Z" }, [], maintenant),
    ).toBeNull();
  });

  it("lecture : une panne rend null, sans exception", async () => {
    const prisma = { contentGenConfig: { findUnique: vi.fn().mockRejectedValue(new Error("x")) } };
    expect(await lireHoraire(prisma as never, maintenant)).toBeNull();
  });
});
