import { describe, expect, it, vi } from "vitest";
import { lireSortiesPlan, LIGNES_MAX } from "../sorties-plan";

const avec = (value: unknown) =>
  ({
    contentGenConfig: { findUnique: vi.fn(async () => (value === undefined ? null : { value })) },
  }) as never;

describe("lecteur « Sorties du plan »", () => {
  it("jamais écrite ou panne : null, jamais un zéro", async () => {
    expect(await lireSortiesPlan(avec(undefined))).toBeNull();
    const panne = {
      contentGenConfig: {
        findUnique: vi.fn(async () => {
          throw new Error("x");
        }),
      },
    } as never;
    expect(await lireSortiesPlan(panne)).toBeNull();
  });

  it("liste les sorties, les plus récentes d'abord, cause « inconnue » par défaut", async () => {
    const v = await lireSortiesPlan(
      avec({
        version: 1,
        dernierTotal: 10,
        dernierJour: "2026-12-11",
        disparues: {
          "https://axion-ia.com/fr/a": { le: "2026-12-10", vuLe: "2026-12-09" },
          "https://axion-ia.com/fr/b": { le: "2026-12-11", vuLe: "2026-12-10", cause: "noindex" },
        },
      }),
    );
    expect(v?.sortiesDuJour).toBe(1);
    expect(v?.lignes.map((l) => [l.adresse.slice(-1), l.cause])).toEqual([
      ["b", "noindex"],
      ["a", "inconnue"],
    ]);
  });

  it("borne la liste", async () => {
    const disparues = Object.fromEntries(
      Array.from({ length: LIGNES_MAX + 5 }, (_, i) => [
        `https://axion-ia.com/fr/p${i}`,
        { le: "2026-12-11", vuLe: null },
      ]),
    );
    const v = await lireSortiesPlan(
      avec({ version: 1, dernierTotal: 1, dernierJour: "2026-12-11", disparues }),
    );
    expect(v?.lignes).toHaveLength(LIGNES_MAX);
    expect(v?.total).toBe(LIGNES_MAX + 5);
    expect(v?.tronquee).toBe(true);
  });

  it("aucun relevé sain (dernierJour vide) : null, jamais un faux zéro", async () => {
    const v = await lireSortiesPlan(
      avec({
        version: 1,
        dernierTotal: 0,
        dernierJour: "",
        dernierPassage: { jour: "2026-12-11", issue: "plan_illisible" },
        disparues: {},
      }),
    );
    expect(v).toBeNull();
  });

  it("les sorties ignorées (registre plein) comptent dans le nombre du jour et sont signalées", async () => {
    const v = await lireSortiesPlan(
      avec({
        version: 1,
        dernierTotal: 10,
        dernierJour: "2026-12-11",
        ignoreesDuJour: 7,
        disparues: { "https://axion-ia.com/fr/b": { le: "2026-12-11", vuLe: null } },
      }),
    );
    expect(v?.sortiesDuJour).toBe(8);
    expect(v?.ignorees).toBe(7);
  });
});
