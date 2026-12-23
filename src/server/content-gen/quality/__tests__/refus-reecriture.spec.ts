import { describe, expect, it, vi } from "vitest";
import {
  executerFileReecritureCas,
  type CasPublie,
  type DependancesFileCas,
} from "../file-reecriture-cas";

describe("refus consignés : démarches concrètes", () => {
  const cas: CasPublie = { id: "c1", slug: "cas", titre: "Cas", html: "<p>faible</p>", essais: 0 };
  const base = (over: Partial<DependancesFileCas>): DependancesFileCas => ({
    env: { CAS_REECRITURE_ACTIVE: "true" },
    reserverQuota: async () => 1,
    coutAujourdhuiUsd: async () => 0,
    candidats: async () => [cas],
    noter: async () => {},
    reecrire: async () => ({ html: "<p>encore faible</p>", coutUsd: 0.1 }),
    controlerDoctrine: async () => [],
    enregistrer: async () => true,
    ...over,
  });

  it("consigne quand le contrôle refuse le texte réécrit", async () => {
    const consignerRefus = vi.fn(async () => {});
    const r = await executerFileReecritureCas(base({ consignerRefus }));
    expect(r.resultats[0]?.statut).toBe("refuse-par-controle");
    expect(consignerRefus).toHaveBeenCalledWith(
      expect.objectContaining({ cas, html: "<p>encore faible</p>" }),
    );
  });

  it("une panne de la liste ne change pas le résultat", async () => {
    const r = await executerFileReecritureCas(
      base({
        consignerRefus: async () => {
          throw new Error("x");
        },
      }),
    );
    expect(r.resultats[0]?.statut).toBe("refuse-par-controle");
  });

  it("éteinte : rien n'est consigné", async () => {
    const consignerRefus = vi.fn(async () => {});
    const r = await executerFileReecritureCas(base({ env: {}, consignerRefus }));
    expect(r.statut).toBe("desactive");
    expect(consignerRefus).not.toHaveBeenCalled();
  });
});
