import { describe, expect, it, vi } from "vitest";
import {
  BORNES_BUDGET_JOUR_USD,
  BORNES_PLAFOND_GENERAL,
  estEssaiPlan2027,
  etatPlan2027,
  lireReglagesPlan2027,
  MARQUEUR_ESSAI_PLAN_2027,
  parJourEffectif,
  PLAN_PAR_JOUR,
  REGLAGES_PLAN_2027_DEFAUT,
  validerEntier,
  validerMontantUsd,
} from "../reglages-console";
import {
  cadencePlan365,
  SUJETS_PLAN_PAR_JOUR_BORNE,
  tickPlan365,
  type PortsPlan365,
} from "../plan-365";
import { verifierConditionsAvantPorte } from "../publication-auto";
import { chargeUtilePlan365 } from "../plan-365";
import type { SujetPlan365 } from "../types";

function sujet(n: number): SujetPlan365 {
  return {
    n,
    jourCible: "2026-12-01",
    id: `C${String(n).padStart(3, "0")}`,
    question: `Comment former une équipe à l'IA, sujet numéro ${n} ?`,
    motCle: `former équipe ia ${n}`,
    intention: "information",
    modele: "guide",
    cta: "diagnostic",
    cible: "PME",
    secteurSlug: null,
    activiteSlug: null,
    titreDate: false,
  };
}
const PLAN = Array.from({ length: 30 }, (_, i) => sujet(i + 1));

function ports(over: Partial<PortsPlan365> = {}) {
  const enfiles: string[] = [];
  const p: PortsPlan365 = {
    env: { CONTENT_PLAN_365: "true" },
    maintenant: () => new Date("2026-12-10T10:00:00Z"),
    compterEnAttenteRelecture: async () => 0,
    compterFileRelectureTotale: async () => 0,
    compterPlanCreesDepuis: async () => enfiles.length,
    identifiantsDejaEnfiles: async () => new Set(enfiles),
    prendreVerrouJour: async () => true,
    articlesPublies: async () => [],
    ecarter: async () => undefined,
    enfiler: async (s) => {
      enfiles.push(s.id);
      return "enfile";
    },
    rendreVerrouJour: async () => undefined,
    jobsPlanTermines: async () => [],
    reprendreJob: async () => true,
    remisEnJeu: async () => new Set(),
    budget: async () => "non_applicable",
    derniereSignatureAlerte: async () => null,
    alerter: async () => undefined,
    journal: () => undefined,
    ...over,
  };
  return { p, enfiles };
}

describe("bornes : une seule source", () => {
  it("5 par défaut, de 1 à 20 ; le plafond de 20 est celui du code partout", () => {
    expect(PLAN_PAR_JOUR).toEqual({ min: 1, max: 20, defaut: 5 });
    expect(SUJETS_PLAN_PAR_JOUR_BORNE).toBe(PLAN_PAR_JOUR.max);
    expect(BORNES_PLAFOND_GENERAL).toEqual({ min: 1, max: 1000 });
    expect(BORNES_BUDGET_JOUR_USD).toEqual({ min: 1, max: 1000 });
  });
});

describe("le plafond de 20 est incassable", () => {
  it("la console refuse 21 et au-delà, 0, négatif, décimal, texte, vide", () => {
    for (const v of [21, 22, 100, 1000, 0, -1, 2.5, "abc", "", "21", null, undefined, Number.NaN]) {
      expect(validerEntier(v, "x", PLAN_PAR_JOUR).ok, String(v)).toBe(false);
    }
    for (const v of [1, 5, 20, "7", "20"]) {
      expect(validerEntier(v, "x", PLAN_PAR_JOUR).ok, String(v)).toBe(true);
    }
  });

  it("même une ligne de base trafiquée ne dépasse jamais 20 à l'application", () => {
    for (const v of [21, 100, 99999, Number.MAX_SAFE_INTEGER, Infinity, 1e9]) {
      expect(parJourEffectif({ ...REGLAGES_PLAN_2027_DEFAUT, parJour: v }, 5)).toBeLessThanOrEqual(
        20,
      );
    }
    // et la lecture ignore une valeur hors bornes stockée
    expect(lireReglagesPlan2027({ allume: true, parJour: 500 }).parJour).toBeNull();
    // l'environnement ne dépasse pas non plus
    expect(parJourEffectif(REGLAGES_PLAN_2027_DEFAUT, 500)).toBe(20);
    expect(cadencePlan365({ CONTENT_PLAN_365_PAR_JOUR: "21" }).parJour).toBe(5);
  });

  it("le tick demande au verrou au plus 20 places, quelle que soit la base", async () => {
    const verrou = vi.fn(async (_jour: string, _max: number) => true);
    const { p } = ports({
      prendreVerrouJour: verrou,
      reglagesConsole: async () => ({ allume: true, parJour: 99999, journal: [] }),
    });
    await tickPlan365(p, PLAN, 3);
    expect(verrou).toHaveBeenCalledTimes(1);
    expect(verrou.mock.calls[0]![1]).toBeLessThanOrEqual(20);
  });
});

describe("interrupteur éteint par défaut", () => {
  it("ligne absente, vide, illisible ou non booléenne vraie : éteint", () => {
    for (const v of [null, undefined, {}, [], "true", 1, { allume: "true" }, { allume: 1 }]) {
      expect(lireReglagesPlan2027(v).allume, JSON.stringify(v)).toBe(false);
    }
    expect(REGLAGES_PLAN_2027_DEFAUT.allume).toBe(false);
    expect(lireReglagesPlan2027({ allume: true }).allume).toBe(true);
  });

  it("le tick n'enfile rien tant que la console est éteinte, même avec CONTENT_PLAN_365=true", async () => {
    const enfiler = vi.fn(async () => "enfile" as const);
    const { p } = ports({ enfiler, reglagesConsole: async () => REGLAGES_PLAN_2027_DEFAUT });
    expect((await tickPlan365(p, PLAN, 3)).issue).toBe("eteint");
    expect(enfiler).not.toHaveBeenCalled();
  });

  it("lecture des réglages en échec : éteint (échec fermé)", async () => {
    const enfiler = vi.fn(async () => "enfile" as const);
    const { p } = ports({
      enfiler,
      reglagesConsole: async () => {
        throw new Error("base illisible");
      },
    });
    expect((await tickPlan365(p, PLAN, 3)).issue).toBe("eteint");
    expect(enfiler).not.toHaveBeenCalled();
  });

  it("coupe-circuit d'environnement : console allumée mais variable absente ou fausse = éteint", async () => {
    for (const env of [{}, { CONTENT_PLAN_365: "false" }, { CONTENT_PLAN_365: "TRUE" }]) {
      const enfiler = vi.fn(async () => "enfile" as const);
      const { p } = ports({
        enfiler,
        env,
        reglagesConsole: async () => ({ allume: true, parJour: null, journal: [] }),
      });
      expect((await tickPlan365(p, PLAN, 3)).issue).toBe("eteint");
      expect(enfiler).not.toHaveBeenCalled();
    }
  });

  it("console allumée ET variable armée : le plan tourne", async () => {
    const { p, enfiles } = ports({
      reglagesConsole: async () => ({ allume: true, parJour: 3, journal: [] }),
    });
    expect((await tickPlan365(p, PLAN, 3)).issue).toBe("enfile");
    expect(enfiles).toHaveLength(1);
  });

  it("l'écran dit clairement quand le serveur retient un plan « allumé »", () => {
    const e = etatPlan2027({
      coupeCircuitEnvAllume: false,
      reglages: { allume: true, parJour: null, journal: [] },
    });
    expect(e.allume).toBe(false);
    if (!e.allume) {
      expect(e.raison).toBe("coupe_circuit_env");
      expect(e.message).toMatch(/CONTENT_PLAN_365/);
      expect(e.message).toMatch(/ÉTEINT PAR LE SERVEUR/);
    }
    expect(
      etatPlan2027({
        coupeCircuitEnvAllume: true,
        reglages: { allume: true, parJour: null, journal: [] },
      }).allume,
    ).toBe(true);
  });
});

describe("validation sans correction muette", () => {
  it("budget : bornes 1 à 1000 $, deux décimales", () => {
    for (const v of [0, 0.5, 1001, -3, "x", "", 1.234]) {
      const r = validerMontantUsd(v, "Budget", BORNES_BUDGET_JOUR_USD);
      expect(r.ok, String(v)).toBe(false);
      if (!r.ok) expect(r.message).toMatch(/Rien n'a été enregistré/);
    }
    expect(validerMontantUsd(12.35, "Budget", BORNES_BUDGET_JOUR_USD)).toEqual({
      ok: true,
      valeur: 12.35,
    });
    expect(validerMontantUsd("15,50", "Budget", BORNES_BUDGET_JOUR_USD)).toEqual({
      ok: true,
      valeur: 15.5,
    });
  });
});

describe("article test : jamais de publication automatique", () => {
  it("la marque ferme la double condition même si tout le reste est allumé", () => {
    const c = chargeUtilePlan365(sujet(1));
    const avec = { ...c.inputPayload, [MARQUEUR_ESSAI_PLAN_2027]: true };
    expect(estEssaiPlan2027(avec)).toBe(true);
    expect(estEssaiPlan2027(c.inputPayload)).toBe(false);
    const r = verifierConditionsAvantPorte({
      inputPayload: avec,
      contentType: "blog_from_title",
      output: {},
      env: { CONTENT_PLAN_365_PUBLICATION_AUTO: "true" },
    });
    expect(r).toEqual({ autorise: false, refus: "essai_plan_2027" });
  });
});
