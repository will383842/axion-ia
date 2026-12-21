// @vitest-environment node
/** C33 — un blocage de budget = une alerte par jour et par budget ; l'alerte ne change jamais la décision. */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/redis", () => ({ redis: {} }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/telegram", () => ({ sendTelegram: vi.fn() }));

import {
  leverBlocageJour,
  leverBudget,
  signalerBlocageJour,
  signalerBudget,
  signalerSeuilJour,
  type BanniereBudget,
  type BanniereBudgetLevee,
  type DepsAlerteBudget,
  type NiveauAlerte,
} from "../alertes-budget";

function faux(opts: { echecEnvoi?: boolean; envoiFalse?: boolean; jour?: string } = {}) {
  const marqueurs = new Set<string>();
  const envoyes: string[] = [];
  const bannieres = new Map<string, BanniereBudget | BanniereBudgetLevee>();
  const actifs = new Map<string, NiveauAlerte>();
  const ecritures: string[] = [];
  const deps: DepsAlerteBudget = {
    maintenant: () => new Date(opts.jour ?? "2026-12-21T10:00:00Z"),
    poserMarqueur: async (cle) => (marqueurs.has(cle) ? false : (marqueurs.add(cle), true)),
    compterEnAttente: async () => 7,
    envoyer: async (t) => {
      if (opts.echecEnvoi) throw new Error("Telegram HS");
      if (opts.envoiFalse) return false;
      envoyes.push(t);
      return true;
    },
    libererMarqueur: async (c) => void marqueurs.delete(c),
    ecrireBanniere: async (c, v) => {
      ecritures.push(c);
      bannieres.set(c, v);
    },
    niveauActif: async (b) => actifs.get(b) ?? null,
    marquerActif: async (b, n) => void actifs.set(b, n),
    retirerActif: async (b) => void actifs.delete(b),
  };
  return { deps, envoyes, bannieres, marqueurs, ecritures };
}

describe("alertes de budget", () => {
  it("la réservation par article citée dans le texte est celle du rédacteur en chef", async () => {
    const { PLAFOND_COUT_ARTICLE_USD } = await import("../equipe/redacteur-en-chef");
    const { RESERVATION_ARTICLE_USD } = await import("../alertes-budget");
    expect(RESERVATION_ARTICLE_USD).toBe(PLAFOND_COUT_ARTICLE_USD);
  });

  it("un blocage = une alerte, avec chiffres, file d'attente, heure de reprise et lien", async () => {
    const f = faux();
    const r = await signalerBlocageJour("plafond_atteint", 62, async () => 62, f.deps);
    expect(r).toBeUndefined();
    expect(f.envoyes).toHaveLength(1);
    expect(f.envoyes[0]).toContain("62 $ dépensés sur 62 $");
    expect(f.envoyes[0]).toContain("7 articles attendent");
    expect(f.envoyes[0]).toContain("demain à 00 h");
    expect(f.envoyes[0]).toContain("ouvrir la console, page Réglages");
    expect(f.envoyes[0]).not.toMatch(/https?:\/\/|\/content-gen\//);
    expect(f.bannieres.get("budget_bloque_jour_generateur")).toMatchObject({ niveau: "bloque" });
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
  });

  it("80 % = un avertissement, une seule fois ; sous 80 % ou au plafond, rien ici", async () => {
    const f = faux();
    await signalerSeuilJour(10, async () => 7, f.deps);
    expect(f.envoyes).toHaveLength(0);
    await signalerSeuilJour(10, async () => 8.5, f.deps);
    await signalerSeuilJour(10, async () => 9, f.deps);
    expect(f.envoyes).toHaveLength(1);
    expect(f.bannieres.get("budget_bloque_jour_generateur")).toMatchObject({
      niveau: "avertissement",
    });
    // Un blocage ensuite reste une alerte distincte (autre niveau).
    await signalerBudget({ budget: "jour_generateur", niveau: "bloque" }, f.deps);
    expect(f.envoyes).toHaveLength(2);
  });

  it("le seuil 80 % ne réécrit pas une bannière « bloqué » du même jour", async () => {
    const f = faux();
    await signalerBudget({ budget: "jour_generateur", niveau: "bloque" }, f.deps);
    const r = await signalerBudget({ budget: "jour_generateur", niveau: "avertissement" }, f.deps);
    expect(r).toBe("deja_fait");
    expect(f.bannieres.get("budget_bloque_jour_generateur")).toMatchObject({ niveau: "bloque" });
    expect(f.envoyes).toHaveLength(1);
  });

  it("refus par réservation (dépense sous le plafond) : le texte dit le reste et les 3 $ par article", async () => {
    const f = faux();
    await signalerBlocageJour("plafond_atteint", 10, async () => 8, f.deps);
    expect(f.envoyes[0]).toContain("Le reste du budget du jour (2 $) ne couvre plus un article");
    expect(f.envoyes[0]).toContain("3 $ réservés par article");
    expect(f.envoyes[0]).not.toContain("atteint :");
  });

  it("envoi refusé (false) ou levé : le marqueur est libéré, le passage suivant réessaie", async () => {
    for (const opts of [{ envoiFalse: true }, { echecEnvoi: true }]) {
      const f = faux(opts);
      vi.spyOn(console, "warn").mockImplementation(() => undefined);
      expect(await signalerBudget({ budget: "jour_generateur", niveau: "bloque" }, f.deps)).toBe(
        "echec",
      );
      expect(f.marqueurs.size).toBe(0);
    }
  });

  it("plafond du jour réellement atteint : même marqueur que l'alerte 100 % de blog-claude (un seul message)", async () => {
    const f = faux();
    const poser = vi.fn(f.deps.poserMarqueur);
    await signalerBlocageJour("plafond_atteint", 10, async () => 10, {
      ...f.deps,
      poserMarqueur: poser,
    });
    expect(poser.mock.calls[0]?.[0]).toBe("blog-claude:plafond-alerte:jour:100:2026-12-21");
    // Le message de blog-claude est parti avant : on ne double pas, mais la bannière reste.
    f.marqueurs.add("blog-claude:plafond-alerte:jour:100:2026-12-21");
    expect(
      await signalerBudget(
        { budget: "jour_generateur", niveau: "bloque", cause: "plafond" },
        f.deps,
      ),
    ).toBe("deja_fait");
  });

  it("le blocage cesse : la bannière passe à actif:false, UNE seule écriture, aucune sans bannière", async () => {
    const f = faux();
    expect(await leverBudget("jour_generateur", f.deps)).toBe(false);
    expect(f.ecritures).toHaveLength(0);
    await signalerBudget({ budget: "jour_generateur", niveau: "bloque" }, f.deps);
    f.ecritures.length = 0;
    expect(await leverBudget("jour_generateur", f.deps)).toBe(true);
    expect(f.bannieres.get("budget_bloque_jour_generateur")).toEqual({
      actif: false,
      budget: "jour_generateur",
    });
    expect(await leverBudget("jour_generateur", f.deps)).toBe(false);
    expect(f.ecritures).toHaveLength(1);
  });

  it("l'avertissement 80 % n'est pas effacé par un job qui passe", async () => {
    const f = faux();
    await signalerBudget({ budget: "jour_generateur", niveau: "avertissement" }, f.deps);
    await leverBlocageJour(f.deps);
    expect(f.bannieres.get("budget_bloque_jour_generateur")).toMatchObject({ actif: true });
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
