import { describe, expect, it } from "vitest";
import { alertesPrives, constatsPrivesFrais } from "../detecteurs";

const maintenant = new Date("2026-12-23T12:00:00Z");
const releve = (prives: unknown, releveLe = "2026-12-23T08:07:00Z") => ({ releveLe, prives });
const sain = {
  statut: "ok",
  familles: [{ famille: "portail", statut: "ok", motifs: [] }],
  plans: { prefixesPrivesDansLesPlans: 0 },
};

describe("R1 : une page privée lisible par Google alerte (grave)", () => {
  it("famille grave : une alerte grave qui nomme la famille et le motif", () => {
    const a = alertesPrives(
      constatsPrivesFrais(
        releve({
          ...sain,
          statut: "grave",
          familles: [{ famille: "portail", statut: "grave", motifs: ["indexable"] }],
        }),
        maintenant,
      ),
    );
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({ grave: true });
    expect(a[0]!.quoi).toMatch(/portail/);
    expect(a[0]!.quoi).toMatch(/lisible par Google/);
  });

  it("adresse privée dans un plan du site : grave aussi", () => {
    const a = alertesPrives(
      constatsPrivesFrais(
        releve({ ...sain, plans: { prefixesPrivesDansLesPlans: 2 } }),
        maintenant,
      ),
    );
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({ grave: true });
  });

  it("tout est privé, signalement mineur, relevé absent ou périmé : silence", () => {
    for (const v of [
      releve(sain),
      releve({ ...sain, familles: [{ famille: "api", statut: "signale", motifs: ["x"] }] }),
      null,
      releve({ ...sain, familles: [{ famille: "a", statut: "grave" }] }, "2026-12-01T08:07:00Z"),
    ]) {
      expect(alertesPrives(constatsPrivesFrais(v, maintenant))).toEqual([]);
    }
  });
});
