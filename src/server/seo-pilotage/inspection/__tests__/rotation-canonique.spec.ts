import { describe, expect, it, vi } from "vitest";

import { executerRotation, type DepsRotation } from "../rotation";

function deps(over: Partial<DepsRotation>): DepsRotation {
  return {
    magasinQuota: { reserver: async (_c, _u, n) => n },
    maintenant: () => new Date("2026-12-04T07:00:00Z"),
    attendre: async () => undefined,
    chargerCandidats: async () => [
      {
        chemin: "/fr/a",
        modifieLe: null,
        derniereInspection: null,
        impressions14: 5,
        impressionsPrecedentes14: 0,
        noindex: false,
      },
    ],
    derniereLigne: async () => null,
    ecrireLigne: async () => undefined,
    marquerVue: async () => undefined,
    inspecter: async () => ({
      etat: "ok",
      resultat: {
        verdict: "NEUTRAL",
        canoniqueGoogle: "https://axion-ia.com/fr/autre",
        canoniqueDeclaree: "https://axion-ia.com/fr/a",
      },
    }),
    ...over,
  };
}

describe("rotation : canonique divergente et résultats enrichis", () => {
  it("signale la page à l'alerte quand la ligne change et les canoniques diffèrent", async () => {
    const alerter = vi.fn(async () => undefined);
    await executerRotation(deps({ alerterCanonique: alerter }));
    expect(alerter).toHaveBeenCalledWith({
      chemin: "/fr/a",
      canoniqueGoogle: "https://axion-ia.com/fr/autre",
      canoniqueDeclaree: "https://axion-ia.com/fr/a",
    });
  });
  it("ne répète pas l'alerte quand la ligne est inchangée", async () => {
    const alerter = vi.fn(async () => undefined);
    await executerRotation(
      deps({
        alerterCanonique: alerter,
        derniereLigne: async () => ({
          verdict: "NEUTRAL",
          couverture: null,
          canoniqueGoogle: "https://axion-ia.com/fr/autre",
          canoniqueDeclaree: "https://axion-ia.com/fr/a",
          dernierPassageRobot: null,
        }),
      }),
    );
    expect(alerter).not.toHaveBeenCalled();
  });
  it("une alerte qui échoue ne casse pas la rotation", async () => {
    const b = await executerRotation(
      deps({
        alerterCanonique: async () => {
          throw new Error("telegram");
        },
      }),
    );
    expect(b.inspectees).toBe(1);
  });
  it("transmet les résultats enrichis à la mémoire", async () => {
    const noter = vi.fn(async () => undefined);
    await executerRotation(
      deps({
        inspecter: async () => ({
          etat: "ok",
          resultat: {},
          enrichis: [{ type: "FAQ", elements: 1, erreurs: 0, avertissements: 0 }],
        }),
        noterEnrichis: noter,
      }),
    );
    expect(noter).toHaveBeenCalledWith("/fr/a", [
      { type: "FAQ", elements: 1, erreurs: 0, avertissements: 0 },
    ]);
  });
});
