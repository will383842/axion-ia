/**
 * Tests : file de réécriture des démarches concrètes (aucun appel Claude, tout est injecté).
 */

import { describe, expect, it, vi } from "vitest";
import {
  casARecrire,
  executerFileReecritureCas,
  plafondJourUsd,
  reecrituresParJour,
  reecritureCasActive,
  type CasPublie,
  type DependancesFileCas,
} from "../file-reecriture-cas";

const MAUVAIS = `<h2>Résultat</h2><p>L'entreprise a réduit son délai de 30 % en six mois.</p>
<blockquote>« Cela a changé notre façon de travailler » — le directeur général</blockquote>`;

const REMPLISSAGE =
  "<p>" +
  "Cette étape demande de lister les tâches, de choisir un outil adapté et de former les équipes. ".repeat(
    160,
  ) +
  "</p>";
const BON = `<h2>Démarche</h2>${REMPLISSAGE}
<p>Voir <a href="https://www.insee.fr/a">INSEE</a>, <a href="https://dares.travail-emploi.gouv.fr/b">DARES</a>,
<a href="https://www.cci.fr/c">CCI</a> et <a href="https://www.bpifrance.fr/d">Bpifrance</a>.</p>`;

const cas = (id: string, html: string, essais = 0): CasPublie => ({
  id,
  slug: `cas-${id}`,
  titre: id,
  html,
  essais,
});

function deps(over: Partial<DependancesFileCas> = {}): DependancesFileCas {
  return {
    env: { CAS_REECRITURE_ACTIVE: "true" },
    reserverQuota: async () => 1,
    coutAujourdhuiUsd: async () => 0,
    candidats: async () => [cas("a", MAUVAIS)],
    noter: vi.fn(async () => {}),
    reecrire: vi.fn(async () => ({ html: BON, coutUsd: 0.4 })),
    controlerDoctrine: vi.fn(async () => []),
    enregistrer: vi.fn(async () => true),
    ...over,
  };
}

describe("interrupteur et plafond", () => {
  it("est éteinte par défaut et seule la valeur « true » l'allume", () => {
    expect(reecritureCasActive({})).toBe(false);
    expect(reecritureCasActive({ CAS_REECRITURE_ACTIVE: "1" })).toBe(false);
    expect(reecritureCasActive({ CAS_REECRITURE_ACTIVE: "true" })).toBe(true);
  });
  it("plafond réglable, défaut 60 $ si valeur invalide", () => {
    expect(plafondJourUsd({})).toBe(60);
    expect(plafondJourUsd({ CAS_REECRITURE_PLAFOND_USD: "-1" })).toBe(60);
    expect(plafondJourUsd({ CAS_REECRITURE_PLAFOND_USD: "5" })).toBe(5);
  });
});

describe("casARecrire", () => {
  it("ne garde que les cas refusés ayant encore des essais", () => {
    const l = casARecrire([cas("a", MAUVAIS), cas("b", BON), cas("c", MAUVAIS, 3)]);
    expect(l.map((c) => c.id)).toEqual(["a"]);
  });
});

describe("réécritures par jour", () => {
  it("entier de 1 à 100, défaut 1", () => {
    expect(reecrituresParJour({})).toBe(1);
    expect(reecrituresParJour({ CAS_REECRITURES_PAR_JOUR: "abc" })).toBe(1);
    expect(reecrituresParJour({ CAS_REECRITURES_PAR_JOUR: "0" })).toBe(1);
    expect(reecrituresParJour({ CAS_REECRITURES_PAR_JOUR: "20" })).toBe(20);
    expect(reecrituresParJour({ CAS_REECRITURES_PAR_JOUR: "500" })).toBe(100);
  });
});

describe("executerFileReecritureCas", () => {
  const ENV20 = { CAS_REECRITURE_ACTIVE: "true", CAS_REECRITURES_PAR_JOUR: "20" };
  /** Liste d'état réaliste : un article réécrit passe le contrôle, donc sort de la liste. */
  function listeVivante(ids: string[]) {
    const faits = new Set<string>();
    const essais = new Map<string, number>();
    return {
      faits,
      essais,
      candidats: async () =>
        ids.map((id) => cas(id, faits.has(id) ? BON : MAUVAIS, essais.get(id) ?? 0)),
      noter: vi.fn(async ({ articleId }: { articleId: string }) => {
        essais.set(articleId, (essais.get(articleId) ?? 0) + 1);
      }),
      enregistrer: vi.fn(async ({ cas: c }: { cas: CasPublie }) => {
        faits.add(c.id);
        return true;
      }),
    };
  }

  it("éteinte : aucun appel", async () => {
    const d = deps({ env: {} });
    expect((await executerFileReecritureCas(d)).statut).toBe("desactive");
    expect(d.reecrire).not.toHaveBeenCalled();
  });

  it("défaut : une seule réécriture par passage, même avec plusieurs articles", async () => {
    let n = 0;
    const l = listeVivante(["a", "b", "c"]);
    const d = deps({ ...l, reserverQuota: async () => ++n });
    const r = await executerFileReecritureCas(d);
    expect(r.resultats).toHaveLength(1);
    expect(d.reecrire).toHaveBeenCalledOnce();
  });

  it("20 par jour : 20 articles réécrits, le 21e reste", async () => {
    let n = 0;
    const ids = Array.from({ length: 25 }, (_, i) => `x${i}`);
    const l = listeVivante(ids);
    const d = deps({ ...l, env: ENV20, reserverQuota: async () => ++n });
    const r = await executerFileReecritureCas(d);
    expect(r.statut).toBe("termine");
    expect(r.resultats).toHaveLength(20);
    expect(r.resultats.every((x) => x.statut === "reecrit")).toBe(true);
    expect(d.reecrire).toHaveBeenCalledTimes(20);
    expect(r.coutUsd).toBeCloseTo(8);
  });

  it("s'arrête toute seule quand la liste est vide, sans appel payant en plus", async () => {
    let n = 0;
    const l = listeVivante(["a", "b"]);
    const d = deps({ ...l, env: ENV20, reserverQuota: async () => ++n });
    const r = await executerFileReecritureCas(d);
    expect(r.statut).toBe("termine");
    expect(r.resultats).toHaveLength(2);
    expect(d.reecrire).toHaveBeenCalledTimes(2);
    // Le lendemain : plus rien.
    const r2 = await executerFileReecritureCas(deps({ ...l, env: ENV20 }));
    expect(r2.statut).toBe("rien-a-faire");
  });

  it("quota du jour déjà consommé : aucun appel", async () => {
    const d = deps({ reserverQuota: async () => 2 });
    expect((await executerFileReecritureCas(d)).statut).toBe("quota");
    expect(d.reecrire).not.toHaveBeenCalled();
  });

  it("plafond atteint d'emblée : aucun appel", async () => {
    const d = deps({ coutAujourdhuiUsd: async () => 60 });
    expect((await executerFileReecritureCas(d)).statut).toBe("plafond");
    expect(d.reecrire).not.toHaveBeenCalled();
  });

  it("plafond atteint en cours de passage : arrêt, le reste attend demain", async () => {
    let n = 0;
    const l = listeVivante(["a", "b", "c", "d"]);
    const d = deps({
      ...l,
      env: { ...ENV20, CAS_REECRITURE_PLAFOND_USD: "1" },
      reserverQuota: async () => ++n,
    }); // 0,4 $ par article : 3e appel porte à 1,2 $ puis arrêt
    const r = await executerFileReecritureCas(d);
    expect(r.statut).toBe("termine");
    expect(r.resultats).toHaveLength(3);
    expect(d.reecrire).toHaveBeenCalledTimes(3);
  });

  it("le coût n'est compté qu'une fois : `noter` alimente le compteur lu par le plafond (20 × 3 $ sous 60 $)", async () => {
    let n = 0;
    let compteur = 0; // comme Redis : `noter` y écrit, `coutAujourdhuiUsd` le relit
    const ids = Array.from({ length: 20 }, (_, i) => `a${i}`);
    const l = listeVivante(ids);
    const d = deps({
      ...l,
      env: { ...ENV20, CAS_REECRITURE_PLAFOND_USD: "60" },
      reserverQuota: async () => ++n,
      coutAujourdhuiUsd: async () => compteur,
      reecrire: vi.fn(async () => ({ html: BON, coutUsd: 3 })),
      noter: vi.fn(async ({ coutUsd }: { articleId: string; coutUsd: number }) => {
        compteur += coutUsd;
      }),
    });
    const r = await executerFileReecritureCas(d);
    expect(r.resultats).toHaveLength(20);
    expect(d.reecrire).toHaveBeenCalledTimes(20);
  });

  it("rien à réécrire si tous les cas passent", async () => {
    const d = deps({ candidats: async () => [cas("b", BON)] });
    expect((await executerFileReecritureCas(d)).statut).toBe("rien-a-faire");
  });

  it("un texte qui passe contrôle et doctrine est enregistré", async () => {
    const d = deps();
    const r = await executerFileReecritureCas(d);
    expect(r.resultats[0]?.statut).toBe("reecrit");
    expect(d.enregistrer).toHaveBeenCalledOnce();
    expect(d.noter).toHaveBeenCalledWith({ articleId: "a", coutUsd: 0.4 });
  });

  it("porte du contrôle qui refuse : ancien texte gardé, essai compté", async () => {
    const d = deps({ reecrire: vi.fn(async () => ({ html: MAUVAIS, coutUsd: 0.4 })) });
    const r = await executerFileReecritureCas(d);
    expect(r.resultats[0]?.statut).toBe("refuse-par-controle");
    expect(d.enregistrer).not.toHaveBeenCalled();
    expect(d.noter).toHaveBeenCalledOnce();
  });

  it("doctrine-check qui refuse : ancien texte gardé, essai compté", async () => {
    const d = deps({ controlerDoctrine: vi.fn(async () => ["CPF : financement"]) });
    const r = await executerFileReecritureCas(d);
    expect(r.resultats[0]?.statut).toBe("refuse-par-doctrine");
    expect(r.resultats[0]?.problemes).toEqual(["CPF : financement"]);
    expect(d.enregistrer).not.toHaveBeenCalled();
    expect(d.noter).toHaveBeenCalledOnce();
  });

  it("refus d'écriture (porte, verrou) : non enregistré", async () => {
    const d = deps({ enregistrer: vi.fn(async () => false) });
    expect((await executerFileReecritureCas(d)).resultats[0]?.statut).toBe("non-enregistre");
  });

  it("reecrire lève une erreur : essai compté, rien n'est écrit, le passage continue", async () => {
    let n = 0;
    const l = listeVivante(["a", "b"]);
    const reecrire = vi
      .fn()
      .mockRejectedValueOnce(new Error("panne Claude"))
      .mockResolvedValue({ html: BON, coutUsd: 0.4 });
    const d = deps({ ...l, env: ENV20, reecrire, reserverQuota: async () => ++n });
    const r = await executerFileReecritureCas(d);
    expect(r.resultats.map((x) => x.statut)).toEqual(["erreur-reecriture", "reecrit"]);
    expect(l.noter).toHaveBeenCalledWith({ articleId: "a", coutUsd: 0 });
  });

  it("3 essais au plus : un article refusé trois fois sort de la file", async () => {
    let n = 0;
    const l = listeVivante(["a"]);
    const d = deps({
      ...l,
      env: ENV20,
      reserverQuota: async () => ++n,
      reecrire: vi.fn(async () => ({ html: MAUVAIS, coutUsd: 0.1 })),
    });
    const r = await executerFileReecritureCas(d);
    // un passage ne réessaie pas deux fois le même article
    expect(r.resultats).toHaveLength(1);
    await executerFileReecritureCas(d);
    await executerFileReecritureCas(d);
    expect(d.reecrire).toHaveBeenCalledTimes(3);
    const apres = await executerFileReecritureCas(d);
    expect(apres.statut).toBe("rien-a-faire");
    expect(d.reecrire).toHaveBeenCalledTimes(3);
  });

  it("deux lancements en même temps : une seule réécriture payée", async () => {
    let compteur = 0;
    const reecrire = vi.fn(async () => ({ html: BON, coutUsd: 0.4 }));
    const commun = { reserverQuota: async () => ++compteur, reecrire };
    const [r1, r2] = await Promise.all([
      executerFileReecritureCas(deps(commun)),
      executerFileReecritureCas(deps(commun)),
    ]);
    expect([r1.statut, r2.statut].sort()).toEqual(["quota", "termine"]);
    expect(reecrire).toHaveBeenCalledOnce();
  });

  it("le quota est réservé avant l'appel payant", async () => {
    const ordre: string[] = [];
    const d = deps({
      reserverQuota: async () => {
        ordre.push("reserver");
        return 1;
      },
      reecrire: vi.fn(async () => {
        ordre.push("reecrire");
        return { html: BON, coutUsd: 0.1 };
      }),
    });
    await executerFileReecritureCas(d);
    expect(ordre).toEqual(["reserver", "reecrire"]);
  });
});
