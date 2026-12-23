/** P-ia-10 : historique des 3 derniers mois, proposition de retrait, phrase du rapport mensuel. */
import { describe, expect, it, vi } from "vitest";

import { historiser, phraseRapport, type Etalonnage } from "../etalonnage";
import { tacheCitabilite } from "../tache";

const calcule = (verdict: "sans_effet" | "effet" | "indetermine"): Etalonnage => ({
  etat: "calcule",
  pages: 80,
  pagesCitees: 40,
  criteres: [{ id: "indexable", r: 0, bas: -0.1, haut: 0.1, verdict }],
});
const insuffisant: Etalonnage = { etat: "insuffisant", pages: 5, pagesCitees: 1, criteres: [] };

const trois = ["2026-10", "2026-11", "2026-12"].reduce<Etalonnage | undefined>(
  (avant, mois) => historiser(calcule("sans_effet"), avant, mois),
  undefined,
)!;

describe("historique de l'étalonnage", () => {
  it("3 mois de suite sans effet : retrait PROPOSÉ, avec la phrase du rapport", () => {
    expect(trois.proposesAuRetrait).toEqual(["indexable"]);
    expect(trois.historique?.["indexable"]).toHaveLength(3);
    expect(trois.phraseRapport).toMatch(/indexable/);
    expect(trois.phraseRapport).toMatch(/décision de Will/);
  });

  it("le même mois recalculé remplace son verdict, sans compter deux fois", () => {
    const deux = historiser(calcule("sans_effet"), undefined, "2026-12");
    const encore = historiser(calcule("sans_effet"), deux, "2026-12");
    expect(encore.historique?.["indexable"]).toHaveLength(1);
    expect(encore.proposesAuRetrait).toEqual([]);
  });

  it("un trou dans les mois ou un effet : pas de proposition ; 3 mois gardés au plus", () => {
    const troue = historiser(
      calcule("sans_effet"),
      historiser(
        calcule("sans_effet"),
        historiser(calcule("sans_effet"), undefined, "2026-07"),
        "2026-11",
      ),
      "2026-12",
    );
    expect(troue.proposesAuRetrait).toEqual([]);
    expect(historiser(calcule("effet"), trois, "2027-01").proposesAuRetrait).toEqual([]);
    expect(historiser(calcule("effet"), trois, "2027-01").historique?.["indexable"]).toHaveLength(
      3,
    );
  });

  it("données insuffisantes : l'historique est gardé tel quel", () => {
    const apres = historiser(insuffisant, trois, "2027-01");
    expect(apres.historique).toEqual(trois.historique);
    expect(phraseRapport(apres)).toMatch(/indéterminé/);
  });

  it("moins de 3 mois de recul : la phrase ne conclut pas", () => {
    const un = historiser(calcule("sans_effet"), undefined, "2026-12");
    expect(un.phraseRapport).toMatch(/pas encore 3 mois/);
    expect(un.phraseRapport).not.toMatch(/aucun critère/);
  });

  it("base illisible : la tâche échoue sans écraser l'historique", async () => {
    const upsert = vi.fn(async () => ({}));
    await expect(
      tacheCitabilite({
        prisma: {
          siteRoute: { findMany: vi.fn(async () => [{ pathRendered: "/fr/a" }]) },
          geoPanelReponse: { findMany: vi.fn(async () => []) },
          contentGenConfig: {
            upsert,
            findUnique: vi.fn(async () => {
              throw new Error("panne");
            }),
          },
        } as never,
        lireHtml: async () => "<html><body><main><h1>T</h1></main></body></html>",
        env: { CITABILITE_ENABLED: "true" },
        attendre: async () => undefined,
      }),
    ).rejects.toThrow("panne");
    expect(upsert).not.toHaveBeenCalled();
  });

  it("la tâche ne perd pas l'historique quand le panel est illisible", async () => {
    const upsert = vi.fn(async (_a: { update: { value: { etalonnage?: Etalonnage } } }) => ({}));
    await tacheCitabilite({
      prisma: {
        siteRoute: { findMany: vi.fn(async () => [{ pathRendered: "/fr/a" }]) },
        geoPanelReponse: {
          findMany: vi.fn(async () => {
            throw new Error("panne");
          }),
        },
        contentGenConfig: {
          upsert,
          findUnique: vi.fn(async () => ({
            value: { semaine: "2026-12-14", pages: [], etalonnage: trois },
          })),
        },
      } as never,
      lireHtml: async () => "<html><body><main><h1>T</h1></main></body></html>",
      maintenant: () => new Date("2026-12-21T09:00:00Z"),
      env: { CITABILITE_ENABLED: "true" },
      attendre: async () => undefined,
    });
    expect(upsert.mock.calls[0]![0].update.value.etalonnage).toEqual(trois);
  });
});
