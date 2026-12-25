import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  contenusApiParJour,
  coutMaxParContenuUsd,
  fileRelectureMax,
  lancerJournee,
  lireReglageChaine,
  RESERVATION_PAR_CONTENU_USD,
  sujetsAutorises,
  type EtatJournee,
  type PortsJournee,
} from "./journee";
import { PLAFOND_APPEL_VERIFICATION_FAITS_USD } from "../providers/blog-claude-plafonds";
import type { Besoin, IssueContenu } from "./orchestrateur";

const etat = (o: Partial<EtatJournee> = {}): EtatJournee => ({
  reglage: { actif: true, sujetsParJour: 3 },
  lancesAujourdhui: 0,
  enAttenteRelecture: 0,
  budgetJourRestantUsd: 20,
  ...o,
});

describe("réglage console", () => {
  it("éteint par défaut, et pour toute valeur illisible", () => {
    expect(lireReglageChaine(undefined).actif).toBe(false);
    expect(lireReglageChaine({}).actif).toBe(false);
    expect(lireReglageChaine("oui").actif).toBe(false);
    expect(lireReglageChaine({ actif: "true" }).actif).toBe(false);
    expect(lireReglageChaine({ actif: true, sujetsParJour: 101 }).actif).toBe(false);
    expect(lireReglageChaine({ actif: true, extra: 1 }).actif).toBe(false);
    expect(lireReglageChaine({ actif: true })).toEqual({ actif: true, sujetsParJour: 3 });
  });
});

describe("sujetsAutorises", () => {
  it("éteint : zéro", () =>
    expect(sujetsAutorises(etat({ reglage: { actif: false, sujetsParJour: 3 } }))).toBe(0));
  it("3 au plus par jour", () => {
    expect(sujetsAutorises(etat())).toBe(3);
    expect(sujetsAutorises(etat({ lancesAujourdhui: 2 }))).toBe(1);
    expect(sujetsAutorises(etat({ lancesAujourdhui: 3 }))).toBe(0);
  });
  it("file de relecture à 10 : arrêt ; à 9 : un seul", () => {
    expect(sujetsAutorises(etat({ enAttenteRelecture: 10 }))).toBe(0);
    expect(sujetsAutorises(etat({ enAttenteRelecture: 9 }))).toBe(1);
  });
  it("plafond jour de 10 $ : 2 contenus (3 $ chacun + 2 $ de pilotage)", () => {
    expect(sujetsAutorises(etat({ budgetJourRestantUsd: 10 }))).toBe(2);
    expect(sujetsAutorises(etat({ budgetJourRestantUsd: 4.9 }))).toBe(0);
  });
  it("plafond propre à la vérification allumé : 8 $ par contenu, donc 3 contenus à 30 $", () => {
    const e = etat({
      reglage: { actif: true, sujetsParJour: 20 },
      budgetJourRestantUsd: 30,
    });
    const allume = { CONTENU_PLAFOND_VERIFICATION_V1: "true" };
    expect(sujetsAutorises(e, allume)).toBe(3);
    expect(sujetsAutorises({ ...e, budgetJourRestantUsd: 9.9 }, allume)).toBe(0);
    for (const v of [undefined, "", "1", "TRUE"]) {
      expect(sujetsAutorises(e, { CONTENU_PLAFOND_VERIFICATION_V1: v })).toBe(9);
    }
  });
  it("coût maximal par contenu : 3 $ éteint, 3 $ + le plafond de l'appel de vérification allumé", () => {
    expect(coutMaxParContenuUsd({})).toBe(RESERVATION_PAR_CONTENU_USD);
    expect(coutMaxParContenuUsd({})).toBe(3);
    expect(coutMaxParContenuUsd({ CONTENU_PLAFOND_VERIFICATION_V1: "true" })).toBe(
      RESERVATION_PAR_CONTENU_USD + PLAFOND_APPEL_VERIFICATION_FAITS_USD,
    );
  });
  it("compteurs corrompus : zéro", () => {
    expect(sujetsAutorises(etat({ budgetJourRestantUsd: NaN }))).toBe(0);
    expect(sujetsAutorises(etat({ lancesAujourdhui: -1 }))).toBe(0);
  });
});

describe("lancerJournee", () => {
  beforeEach(() => vi.stubEnv("CONTENT_CHAINE_EDITORIALE", "true"));
  afterEach(() => vi.unstubAllEnvs());

  const issue: IssueContenu = { issue: "reporte", coutUsd: 0 };
  function ports(reglage: unknown, lances = { n: 0 }) {
    const lancer = vi.fn(async () => {
      lances.n++;
      return issue;
    });
    const p: PortsJournee = {
      lireReglage: async () => reglage,
      compterLancesAujourdhui: async () => lances.n,
      compterEnAttenteRelecture: async () => 0,
      budgetJourRestantUsd: async () => 50,
      prendreBesoins: async () => [{ contenuId: "x" } as unknown as Besoin],
      lancer,
    };
    return { p, lancer };
  }

  it("interrupteur d'environnement éteint : rien", async () => {
    vi.stubEnv("CONTENT_CHAINE_EDITORIALE", "");
    const { p, lancer } = ports({ actif: true });
    expect((await lancerJournee(p)).raisonArret).toBe("interrupteur");
    expect(lancer).not.toHaveBeenCalled();
  });
  it("réglage éteint : rien", async () => {
    const { p, lancer } = ports(undefined);
    expect((await lancerJournee(p)).raisonArret).toBe("eteint");
    expect(lancer).not.toHaveBeenCalled();
  });
  it("allumé : 3 sujets au plus", async () => {
    const { p, lancer } = ports({ actif: true });
    const b = await lancerJournee(p);
    expect(b.lances).toBe(3);
    expect(lancer).toHaveBeenCalledTimes(3);
  });
  it("déjà 2 lancés aujourd'hui : un seul de plus", async () => {
    const { p, lancer } = ports({ actif: true }, { n: 2 });
    await lancerJournee(p);
    expect(lancer).toHaveBeenCalledTimes(1);
  });
});

describe("B5 — limites par jour réglables, défauts inchangés", () => {
  it("défauts : 3 sujets, 2 contenus API", () => {
    expect(lireReglageChaine({ actif: true })).toEqual({ actif: true, sujetsParJour: 3 });
    expect(contenusApiParJour(lireReglageChaine({ actif: true }))).toBe(2);
  });
  it("sujetsParJour et contenusApiParJour se règlent (jusqu'à 100)", () => {
    const r = lireReglageChaine({ actif: true, sujetsParJour: 20, contenusApiParJour: 20 });
    expect(r.sujetsParJour).toBe(20);
    expect(contenusApiParJour(r)).toBe(20);
    expect(lireReglageChaine({ actif: true, contenusApiParJour: 101 }).actif).toBe(false);
  });
  it("sujetsAutorises dépasse 3 quand le réglage le permet", () => {
    expect(
      sujetsAutorises(
        etat({ reglage: { actif: true, sujetsParJour: 20 }, budgetJourRestantUsd: 200 }),
      ),
    ).toBe(10);
  });
});

describe("C31 — fileRelectureMax réglable (défaut 10, bornes 1 à 60)", () => {
  it("absent = 10, comme avant", () => {
    expect(fileRelectureMax(lireReglageChaine({ actif: true }))).toBe(10);
  });
  it("se règle dans la plage", () => {
    expect(fileRelectureMax(lireReglageChaine({ actif: true, fileRelectureMax: 25 }))).toBe(25);
  });
  it("hors bornes = borné à 1 et 60, sans éteindre la chaîne", () => {
    const bas = lireReglageChaine({ actif: true, fileRelectureMax: 0 });
    const haut = lireReglageChaine({ actif: true, fileRelectureMax: 500 });
    expect(bas.actif).toBe(true);
    expect(fileRelectureMax(bas)).toBe(1);
    expect(fileRelectureMax(haut)).toBe(60);
    expect(fileRelectureMax(lireReglageChaine({ actif: true, fileRelectureMax: 7.9 }))).toBe(7);
  });
  it("sujetsAutorises suit le réglage", () => {
    const reglage = lireReglageChaine({ actif: true, sujetsParJour: 50, fileRelectureMax: 20 });
    expect(
      sujetsAutorises(etat({ reglage, enAttenteRelecture: 10, budgetJourRestantUsd: 100 })),
    ).toBe(10);
    expect(
      sujetsAutorises(etat({ reglage, enAttenteRelecture: 20, budgetJourRestantUsd: 100 })),
    ).toBe(0);
  });
  it("sans réglage, la file reste arrêtée à 10", () => {
    const reglage = lireReglageChaine({ actif: true });
    expect(
      sujetsAutorises(etat({ reglage, enAttenteRelecture: 10, budgetJourRestantUsd: 100 })),
    ).toBe(0);
  });
});
