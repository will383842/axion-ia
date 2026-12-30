/** Défaut 7 : quand un titre du plan déjà reporté doit-il attendre ? */
import { describe, expect, it } from "vitest";

import { motifAttentePlan, type TitreAuReveil } from "../lib-attente-plan";

const titre = (extra: Partial<TitreAuReveil> = {}): TitreAuReveil => ({
  inputPayload: { plan365: { id: "C575" } },
  errorMessage: "chaine_reportee: HTTP 529",
  data: {},
  brouillonDejaPaye: false,
  ...extra,
});
const ports = (plan: boolean, chaine: boolean) => ({
  planAllume: async () => plan,
  chaineAllumee: async () => chaine,
});

describe("motifAttentePlan", () => {
  it("report de la chaîne : attend si le plan ou la chaîne est éteint", async () => {
    expect(await motifAttentePlan(titre(), ports(false, true))).toBe("plan 2027 éteint");
    expect(await motifAttentePlan(titre(), ports(true, false))).toBe("chaîne éditoriale éteinte");
    expect(await motifAttentePlan(titre(), ports(true, true))).toBeNull();
  });

  it("autre report : plan allumé et chaîne éteinte, l'ancien générateur reste la voie", async () => {
    const t = titre({ errorMessage: "report_plafond_jour: 1" });
    expect(await motifAttentePlan(t, ports(true, false))).toBeNull();
    expect(await motifAttentePlan(t, ports(false, false))).toBe("plan 2027 éteint");
  });

  it.each([
    ["jamais reporté", titre({ errorMessage: null })],
    ["hors plan", titre({ inputPayload: {} })],
    ["lancement à la main", titre({ data: { lancementManuel: true } })],
    ["brouillon déjà payé", titre({ brouillonDejaPaye: true })],
    ["article test", titre({ inputPayload: { plan365: {}, essaiPlan2027: true } })],
  ])("jamais retenu : %s", async (_nom, t) => {
    expect(await motifAttentePlan(t, ports(false, false))).toBeNull();
  });
});
