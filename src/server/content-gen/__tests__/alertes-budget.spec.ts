// @vitest-environment node
/** C33 — un blocage de budget = une alerte par jour et par budget ; l'alerte ne change jamais la décision. */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/redis", () => ({ redis: {} }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/telegram", () => ({ sendTelegram: vi.fn() }));

import {
  signalerBlocageJour,
  signalerBudget,
  signalerSeuilJour,
  type BanniereBudget,
  type DepsAlerteBudget,
} from "../alertes-budget";
import { budgetEstLaCause, sujetsAutorises, lancerJournee } from "../chaine/journee";

function faux(opts: { echecEnvoi?: boolean; jour?: string } = {}) {
  const marqueurs = new Set<string>();
  const envoyes: string[] = [];
  const bannieres = new Map<string, BanniereBudget>();
  const deps: DepsAlerteBudget = {
    maintenant: () => new Date(opts.jour ?? "2026-12-21T10:00:00Z"),
    poserMarqueur: async (cle) => (marqueurs.has(cle) ? false : (marqueurs.add(cle), true)),
    compterEnAttente: async () => 7,
    envoyer: async (t) => {
      if (opts.echecEnvoi) throw new Error("Telegram HS");
      envoyes.push(t);
    },
    ecrireBanniere: async (c, v) => void bannieres.set(c, v),
    lien: (e) => `https://site.test/console/content-gen/${e}`,
  };
  return { deps, envoyes, bannieres };
}

describe("alertes de budget", () => {
  it("un blocage = une alerte, avec chiffres, file d'attente, heure de reprise et lien", async () => {
    const f = faux();
    const r = await signalerBlocageJour("plafond_atteint", 62, async () => 62, f.deps);
    expect(r).toBeUndefined();
    expect(f.envoyes).toHaveLength(1);
    expect(f.envoyes[0]).toContain("62 $ dépensés sur 62 $");
    expect(f.envoyes[0]).toContain("7 articles attendent");
    expect(f.envoyes[0]).toContain("demain à 00 h");
    expect(f.envoyes[0]).toContain("/content-gen/settings/policies");
    expect(f.bannieres.get("budget_bloque_jour_generateur")?.niveau).toBe("bloque");
  });

  it("deux blocages le même jour pour le même budget = une seule alerte", async () => {
    const f = faux();
    expect(await signalerBudget({ budget: "jour_generateur", niveau: "bloque" }, f.deps)).toBe(
      "envoye",
    );
    expect(await signalerBudget({ budget: "jour_generateur", niveau: "bloque" }, f.deps)).toBe(
      "deja_fait",
    );
    expect(f.envoyes).toHaveLength(1);
  });

  it("le lendemain, le même budget alerte de nouveau", async () => {
    const marqueurs = new Set<string>();
    const a = faux({ jour: "2026-12-21T10:00:00Z" });
    const b = faux({ jour: "2026-12-22T10:00:00Z" });
    const poser = async (c: string) => (marqueurs.has(c) ? false : (marqueurs.add(c), true));
    await signalerBudget(
      { budget: "jour_generateur", niveau: "bloque" },
      { ...a.deps, poserMarqueur: poser },
    );
    await signalerBudget(
      { budget: "jour_generateur", niveau: "bloque" },
      { ...b.deps, poserMarqueur: poser },
    );
    expect(a.envoyes).toHaveLength(1);
    expect(b.envoyes).toHaveLength(1);
  });

  it("deux budgets différents = deux alertes", async () => {
    const f = faux();
    await signalerBudget({ budget: "jour_generateur", niveau: "bloque" }, f.deps);
    await signalerBudget({ budget: "boucle_qualite_mois", niveau: "bloque" }, f.deps);
    expect(f.envoyes).toHaveLength(2);
    expect(f.envoyes[1]).toContain("1er du mois prochain");
    expect(f.envoyes[1]).toContain("/content-gen/settings/quality-loop");
  });

  it("80 % = un avertissement, une seule fois ; sous 80 % ou au plafond, rien ici", async () => {
    const f = faux();
    await signalerSeuilJour(10, async () => 7, f.deps);
    expect(f.envoyes).toHaveLength(0);
    await signalerSeuilJour(10, async () => 8.5, f.deps);
    await signalerSeuilJour(10, async () => 9, f.deps);
    expect(f.envoyes).toHaveLength(1);
    expect(f.bannieres.get("budget_bloque_jour_generateur")?.niveau).toBe("avertissement");
    // Un blocage ensuite reste une alerte distincte (autre niveau).
    await signalerBudget({ budget: "jour_generateur", niveau: "bloque" }, f.deps);
    expect(f.envoyes).toHaveLength(2);
  });

  it("échec d'envoi Telegram : aucune exception, la décision de blocage n'est pas touchée", async () => {
    const f = faux({ echecEnvoi: true });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    await expect(
      signalerBlocageJour("plafond_atteint", 15, async () => 15, f.deps),
    ).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
    // Le verdict de blocage vient d'ailleurs et reste identique.
    const { verifierPlafondJour } = await import("../queue/plafond-jour");
    const v = await verifierPlafondJour(async () => 15, 15, false).catch(() => null);
    expect(v).toMatchObject({ retenu: true, motif: "plafond_atteint" });
  });

  it("registre illisible = alerte distincte « je ne peux pas lire les dépenses »", async () => {
    const f = faux();
    await signalerBlocageJour("registre_illisible", 15, async () => Number.NaN, f.deps);
    await signalerBlocageJour("plafond_atteint", 15, async () => 15, f.deps);
    expect(f.envoyes).toHaveLength(2);
    expect(f.envoyes[0]).toContain("Je ne peux pas lire les dépenses");
    expect(f.bannieres.has("budget_bloque_registre_depenses")).toBe(true);
  });

  it("l'échec de la bannière ou du comptage ne coupe pas l'envoi", async () => {
    const f = faux();
    const deps: DepsAlerteBudget = {
      ...f.deps,
      compterEnAttente: async () => {
        throw new Error("base HS");
      },
      ecrireBanniere: async () => {
        throw new Error("base HS");
      },
    };
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect(await signalerBudget({ budget: "jour_generateur", niveau: "bloque" }, deps)).toBe(
      "envoye",
    );
  });
});

describe("chaîne : le budget comme cause d'arrêt", () => {
  const reglage = { actif: true, sujetsParJour: 5 } as never;
  it("budget épuisé = cause budget ; file pleine ou limite atteinte = pas le budget", () => {
    const base = { reglage, lancesAujourdhui: 0, enAttenteRelecture: 0 };
    expect(budgetEstLaCause({ ...base, budgetJourRestantUsd: 1 })).toBe(true);
    expect(sujetsAutorises({ ...base, budgetJourRestantUsd: 1 })).toBe(0);
    expect(budgetEstLaCause({ ...base, lancesAujourdhui: 5, budgetJourRestantUsd: 1 })).toBe(false);
    expect(budgetEstLaCause({ ...base, budgetJourRestantUsd: 100 })).toBe(false);
  });

  it("lancerJournee appelle l'alerte, même si elle échoue, et s'arrête pareil", async () => {
    vi.stubEnv("CONTENT_CHAINE_EDITORIALE", "true");
    const surBudgetBloque = vi.fn().mockRejectedValue(new Error("HS"));
    const bilan = await lancerJournee({
      lireReglage: async () => ({ actif: true, sujetsParJour: 5 }),
      compterLancesAujourdhui: async () => 0,
      compterEnAttenteRelecture: async () => 0,
      budgetJourRestantUsd: async () => 0,
      prendreBesoins: async () => [],
      lancer: async () => {
        throw new Error("ne doit pas être appelé");
      },
      surBudgetBloque,
    });
    expect(surBudgetBloque).toHaveBeenCalledTimes(1);
    expect(bilan.raisonArret).toBe("aucun_autorise");
  });
});
