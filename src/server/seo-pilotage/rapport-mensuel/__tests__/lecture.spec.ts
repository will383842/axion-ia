import { describe, expect, it } from "vitest";

import { lireDonneesMensuelles, variations } from "../lecture";

const jours = (mois: string, n: number) =>
  Array.from({ length: n }, (_, i) => ({
    jour: new Date(`${mois}-${String(i + 1).padStart(2, "0")}T00:00:00Z`),
  }));

/** Seule la collecte Search Console répond : toutes les autres sources sont en panne. */
function base(mesures: Record<string, number>) {
  return {
    gscImportRun: {
      findMany: async ({ where }: { where: { jour: { gte: Date } } }) => {
        const mois = where.jour.gte.toISOString().slice(0, 7);
        return jours(mois, mesures[mois] ?? 0);
      },
    },
    gscPageJour: {
      aggregate: async () => ({ _sum: { clics: 12, impressions: 300, positionSum: 900 } }),
      groupBy: async () => [{ chemin: "/fr/a", _sum: { clics: 4 } }],
    },
  } as never;
}

const maintenant = new Date("2027-01-04T08:00:00Z");

describe("lectures du rapport mensuel", () => {
  it("source en panne : `null` (pas encore mesuré), les autres restent lues", async () => {
    const d = await lireDonneesMensuelles(
      base({ "2026-12": 31, "2026-11": 30 }),
      "2026-12",
      maintenant,
    );
    expect(d.totaux).toMatchObject({ clics: 12, clicsAvant: 12 });
    expect(d.hausses).toEqual([]);
    expect([d.corrections, d.alertes, d.depensesUsd, d.attendu]).toEqual([null, null, null, null]);
  });

  it("mois précédent incomplet : aucune hausse, baisse ni valeur d'avant", async () => {
    const d = await lireDonneesMensuelles(
      base({ "2026-12": 31, "2026-11": 29 }),
      "2026-12",
      maintenant,
    );
    expect(d.hausses).toBeNull();
    expect(d.baisses).toBeNull();
    expect(d.totaux?.clicsAvant).toBeNull();
  });

  it("aucun jour collecté : pas de totaux, jamais 0", async () => {
    const d = await lireDonneesMensuelles(base({}), "2026-12", maintenant);
    expect(d.totaux).toBeNull();
  });

  it("hausses et baisses triées par écart ; adresses avec « @ » écartées", () => {
    const v = variations(
      new Map([
        ["/a", 10],
        ["/b", 50],
        ["/x@y", 1],
      ]),
      new Map([
        ["/a", 30],
        ["/c", 5],
        ["/x@y", 99],
      ]),
    );
    expect(v.hausses.map((p) => p.chemin)).toEqual(["/a", "/c"]);
    expect(v.baisses.map((p) => p.chemin)).toEqual(["/b"]);
  });
});
