import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/redis", () => ({ redis: {} }));
vi.mock("@/lib/telegram", () => ({ sendTelegram: vi.fn() }));

import {
  __resetAlertesBudgetMemoire,
  signalerBudget,
  signalerSiProche,
  type BandeauBudget,
  type PortsAlerteBudget,
} from "../alertes-budget";
import { alerterBlocageJour, avertirSiJourProche } from "../queue/alerte-plafond-jour";
import { verifierPlafondJour } from "../queue/plafond-jour";
import { budgetEstLaCause, lancerJournee, type PortsJournee } from "../chaine/journee";

const MIDI = new Date("2026-12-21T11:00:00.000Z");

/** Ports en mémoire : même contrat que Redis (SET NX) et que `ContentGenConfig`. */
function ports(
  opts: { telegramEchoue?: boolean; telegramLeve?: boolean; enAttente?: number } = {},
) {
  const cles = new Set<string>();
  const bandeaux = new Map<string, BandeauBudget>();
  const envoyes: string[] = [];
  const p: PortsAlerteBudget = {
    reclamer: async (c) => (cles.has(c) ? false : (cles.add(c), true)),
    liberer: async (c) => void cles.delete(c),
    envoyer: async (t) => {
      if (opts.telegramLeve) throw new Error("réseau");
      if (opts.telegramEchoue) return false;
      envoyes.push(t);
      return true;
    },
    poserBandeau: async (c, v) => void bandeaux.set(c, v),
    lireBandeau: async (c) => bandeaux.get(c) ?? null,
    compterEnAttente: async () => opts.enAttente ?? 7,
  };
  return { p, envoyes, bandeaux };
}

beforeEach(() => {
  __resetAlertesBudgetMemoire();
  vi.stubEnv("CONTENT_CHAINE_EDITORIALE", "true");
});

describe("alertes de budget (C33)", () => {
  it("un blocage = une alerte Telegram + un bandeau lisible", async () => {
    const { p, envoyes, bandeaux } = ports();
    const ok = await signalerBudget(
      { budget: "jour", niveau: "blocage", depenseUsd: 62, plafondUsd: 62, maintenant: MIDI },
      p,
    );
    expect(ok).toBe(true);
    expect(envoyes).toHaveLength(1);
    expect(envoyes[0]).toContain("Budget du jour atteint : 62,00 $ dépensés sur 62,00 $.");
    expect(envoyes[0]).toContain("7 articles attendent.");
    expect(envoyes[0]).toContain("demain à 7 h");
    expect(envoyes[0]).toContain("Régler le budget");
    const b = bandeaux.get("budget_bloque:jour");
    expect(b?.niveau).toBe("blocage");
    expect(b?.ecran).toBe("/settings/policies");
    expect(Date.parse(b!.jusqua)).toBeGreaterThan(MIDI.getTime());
  });

  it("deux blocages le même jour pour le même budget = un seul message", async () => {
    const { p, envoyes } = ports();
    const a = { budget: "jour", niveau: "blocage", depenseUsd: 62, plafondUsd: 62 } as const;
    await signalerBudget({ ...a, maintenant: MIDI }, p);
    const second = await signalerBudget(
      { ...a, maintenant: new Date(MIDI.getTime() + 3_600_000) },
      p,
    );
    expect(second).toBe(false);
    expect(envoyes).toHaveLength(1);
  });

  it("le lendemain, le même budget reprévient", async () => {
    const { p, envoyes } = ports();
    const a = { budget: "jour", niveau: "blocage", depenseUsd: 62, plafondUsd: 62 } as const;
    await signalerBudget({ ...a, maintenant: MIDI }, p);
    await signalerBudget({ ...a, maintenant: new Date(MIDI.getTime() + 86_400_000) }, p);
    expect(envoyes).toHaveLength(2);
  });

  it("deux budgets différents = deux messages", async () => {
    const { p, envoyes } = ports();
    await signalerBudget(
      { budget: "jour", niveau: "blocage", depenseUsd: 62, plafondUsd: 62, maintenant: MIDI },
      p,
    );
    await signalerBudget(
      {
        budget: "boucle_qualite_mois",
        niveau: "blocage",
        depenseUsd: 100,
        plafondUsd: 100,
        maintenant: MIDI,
      },
      p,
    );
    expect(envoyes).toHaveLength(2);
    expect(envoyes[1]).toContain("1er du mois prochain");
  });

  it("80 % = un avertissement, une seule fois, sans rien affirmer de bloqué", async () => {
    const { p, envoyes, bandeaux } = ports();
    expect(await signalerSiProche("jour", 50, 62, p, MIDI)).toBe(true);
    expect(await signalerSiProche("jour", 55, 62, p, MIDI)).toBe(false);
    expect(await signalerSiProche("jour", 10, 62, p, MIDI)).toBe(false);
    expect(await signalerSiProche("jour", 62, 62, p, MIDI)).toBe(false);
    expect(envoyes).toHaveLength(1);
    expect(envoyes[0]).toContain("Rien n'est bloqué");
    expect(bandeaux.get("budget_bloque:jour")?.niveau).toBe("avertissement");
  });

  it("un avertissement ne remplace pas un blocage encore valable", async () => {
    const { p, bandeaux } = ports();
    await signalerBudget(
      { budget: "jour", niveau: "blocage", depenseUsd: 62, plafondUsd: 62, maintenant: MIDI },
      p,
    );
    await signalerBudget(
      { budget: "jour", niveau: "avertissement", depenseUsd: 50, plafondUsd: 62, maintenant: MIDI },
      p,
    );
    expect(bandeaux.get("budget_bloque:jour")?.niveau).toBe("blocage");
  });

  it("échec ou exception Telegram : aucune exception, la clé est rendue pour un nouvel essai", async () => {
    const casse = ports({ telegramLeve: true });
    await expect(
      signalerBudget(
        { budget: "jour", niveau: "blocage", depenseUsd: 62, plafondUsd: 62 },
        casse.p,
      ),
    ).resolves.toBe(false);
    const refuse = ports({ telegramEchoue: true });
    await expect(
      signalerBudget(
        { budget: "jour", niveau: "blocage", depenseUsd: 62, plafondUsd: 62 },
        refuse.p,
      ),
    ).resolves.toBe(false);
    // clé libérée : un envoi qui marche ensuite part bien.
    expect(
      await signalerBudget(
        { budget: "jour", niveau: "blocage", depenseUsd: 62, plafondUsd: 62 },
        ports().p,
      ),
    ).toBe(true);
  });

  it("tous les ports en panne : ne lève toujours pas", async () => {
    const hs: PortsAlerteBudget = {
      reclamer: async () => {
        throw new Error("redis");
      },
      liberer: async () => {
        throw new Error("redis");
      },
      envoyer: async () => {
        throw new Error("telegram");
      },
      poserBandeau: async () => {
        throw new Error("base");
      },
      lireBandeau: async () => {
        throw new Error("base");
      },
      compterEnAttente: async () => {
        throw new Error("base");
      },
    };
    await expect(
      signalerBudget({ budget: "jour", niveau: "blocage", depenseUsd: 1, plafondUsd: 1 }, hs),
    ).resolves.toBe(false);
  });
});

describe("pont plafond du jour", () => {
  it("registre illisible : alerte distincte « je ne peux pas lire les dépenses »", async () => {
    const { p, envoyes } = ports();
    await alerterBlocageJour({ motif: "registre_illisible", plafondUsd: 62, ports: p });
    await alerterBlocageJour({
      motif: "plafond_atteint",
      plafondUsd: 62,
      lireDepense: async () => 62,
      ports: p,
    });
    expect(envoyes).toHaveLength(2);
    expect(envoyes[0]).toContain("Je ne peux pas lire les dépenses du jour");
    expect(envoyes[1]).toContain("Budget du jour atteint");
  });

  it("blocage par réservation (dépense < plafond) : dit « dépensés ou réservés »", async () => {
    const { p, envoyes } = ports();
    await alerterBlocageJour({
      motif: "plafond_atteint",
      plafondUsd: 62,
      lireDepense: async () => 60,
      ports: p,
    });
    expect(envoyes[0]).toContain("60,00 $ dépensés ou réservés sur 62,00 $");
  });

  it("dépense illisible au moment de l'alerte : le blocage est signalé quand même", async () => {
    const { p, envoyes } = ports();
    await alerterBlocageJour({
      motif: "plafond_atteint",
      plafondUsd: 62,
      lireDepense: async () => {
        throw new Error("base");
      },
      ports: p,
    });
    expect(envoyes).toHaveLength(1);
  });

  it("avertissement à 80 % depuis la dépense lue", async () => {
    const { p, envoyes } = ports();
    await avertirSiJourProche({ plafondUsd: 100, lireDepense: async () => 85, ports: p });
    await avertirSiJourProche({ plafondUsd: 100, lireDepense: async () => 90, ports: p });
    expect(envoyes).toHaveLength(1);
  });

  it("l'alerte ne change jamais la décision de blocage", async () => {
    // Le verdict ne dépend que des montants : alerte absente, en panne ou présente, même résultat.
    const verdict = await verifierPlafondJour(async () => 62, 62, false);
    expect(verdict).toMatchObject({ retenu: true, motif: "plafond_atteint" });
    await alerterBlocageJour({
      motif: "plafond_atteint",
      plafondUsd: 62,
      ports: ports({ telegramLeve: true }).p,
    });
    expect(await verifierPlafondJour(async () => 62, 62, false)).toEqual(verdict);
    expect(await verifierPlafondJour(async () => Number.NaN, 62, false)).toMatchObject({
      motif: "registre_illisible",
    });
  });
});

describe("chaîne du jour : budget épuisé", () => {
  const reglage = { actif: true, sujetsParJour: 5 };
  function portsJournee(
    budget: number,
    signal: PortsJournee["signalerBudgetEpuise"],
  ): PortsJournee {
    return {
      lireReglage: async () => reglage,
      compterLancesAujourdhui: async () => 0,
      compterEnAttenteRelecture: async () => 0,
      budgetJourRestantUsd: async () => budget,
      prendreBesoins: async () => [],
      lancer: async () => {
        throw new Error("ne doit pas lancer");
      },
      ...(signal ? { signalerBudgetEpuise: signal } : {}),
    };
  }

  it("budget épuisé : signalé, et l'arrêt reste « aucun_autorise »", async () => {
    const signal = vi.fn(async () => undefined);
    const bilan = await lancerJournee(portsJournee(1, signal));
    expect(bilan.raisonArret).toBe("aucun_autorise");
    expect(signal).toHaveBeenCalledTimes(1);
  });

  it("signal qui échoue : même décision, aucune exception", async () => {
    const bilan = await lancerJournee(
      portsJournee(1, async () => {
        throw new Error("telegram");
      }),
    );
    expect(bilan.raisonArret).toBe("aucun_autorise");
  });

  it("pas de signal quand le budget n'est pas la cause", () => {
    expect(
      budgetEstLaCause({
        reglage,
        lancesAujourdhui: 5,
        enAttenteRelecture: 0,
        budgetJourRestantUsd: 0,
      }),
    ).toBe(false);
    expect(
      budgetEstLaCause({
        reglage,
        lancesAujourdhui: 0,
        enAttenteRelecture: 0,
        budgetJourRestantUsd: 1,
      }),
    ).toBe(true);
  });
});
