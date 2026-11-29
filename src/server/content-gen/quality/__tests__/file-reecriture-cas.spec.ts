/**
 * Tests : file de réécriture des démarches concrètes (aucun appel Claude, tout est injecté).
 */

import { describe, expect, it, vi } from "vitest";
import {
  casARecrire,
  executerFileReecritureCas,
  plafondJourUsd,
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
  it("plafond réglable, défaut 3 $ si valeur invalide", () => {
    expect(plafondJourUsd({})).toBe(3);
    expect(plafondJourUsd({ CAS_REECRITURE_PLAFOND_USD: "-1" })).toBe(3);
    expect(plafondJourUsd({ CAS_REECRITURE_PLAFOND_USD: "5" })).toBe(5);
  });
});

describe("casARecrire", () => {
  it("ne garde que les cas refusés ayant encore des essais", () => {
    const l = casARecrire([cas("a", MAUVAIS), cas("b", BON), cas("c", MAUVAIS, 3)]);
    expect(l.map((c) => c.id)).toEqual(["a"]);
  });
});

describe("executerFileReecritureCas", () => {
  it("éteinte : aucun appel", async () => {
    const d = deps({ env: {} });
    expect((await executerFileReecritureCas(d)).statut).toBe("desactive");
    expect(d.reecrire).not.toHaveBeenCalled();
  });

  it("une par jour : quota atteint, aucun appel", async () => {
    const d = deps({ reserverQuota: async () => 2 });
    expect((await executerFileReecritureCas(d)).statut).toBe("quota");
    expect(d.reecrire).not.toHaveBeenCalled();
  });

  it("plafond de coût atteint : aucun appel", async () => {
    const d = deps({ coutAujourdhuiUsd: async () => 3 });
    expect((await executerFileReecritureCas(d)).statut).toBe("plafond");
    expect(d.reecrire).not.toHaveBeenCalled();
  });

  it("rien à réécrire si tous les cas passent", async () => {
    const d = deps({ candidats: async () => [cas("b", BON)] });
    expect((await executerFileReecritureCas(d)).statut).toBe("rien-a-faire");
  });

  it("un texte réécrit qui passe le contrôle est enregistré", async () => {
    const d = deps();
    const r = await executerFileReecritureCas(d);
    expect(r.statut).toBe("reecrit");
    expect(d.enregistrer).toHaveBeenCalledOnce();
    expect(d.noter).toHaveBeenCalledWith({ articleId: "a", coutUsd: 0.4 });
  });

  it("un texte réécrit qui échoue encore n'écrase rien mais compte l'essai", async () => {
    const d = deps({ reecrire: vi.fn(async () => ({ html: MAUVAIS, coutUsd: 0.4 })) });
    const r = await executerFileReecritureCas(d);
    expect(r.statut).toBe("refuse-par-controle");
    expect(d.enregistrer).not.toHaveBeenCalled();
    expect(d.noter).toHaveBeenCalledOnce();
  });

  it("refus d'écriture (porte, verrou) : non enregistré", async () => {
    const d = deps({ enregistrer: vi.fn(async () => false) });
    expect((await executerFileReecritureCas(d)).statut).toBe("non-enregistre");
  });

  it("reecrire lève une erreur : l'essai est compté (noter), rien n'est écrit", async () => {
    const d = deps({
      reecrire: vi.fn(async () => {
        throw new Error("panne Claude");
      }),
    });
    const r = await executerFileReecritureCas(d);
    expect(r.statut).toBe("erreur-reecriture");
    expect(d.noter).toHaveBeenCalledOnce();
    expect(d.noter).toHaveBeenCalledWith({ articleId: "a", coutUsd: 0 });
    expect(d.enregistrer).not.toHaveBeenCalled();
  });

  it("deux lancements en même temps : une seule réécriture payée", async () => {
    let compteur = 0;
    const reecrire = vi.fn(async () => ({ html: BON, coutUsd: 0.4 }));
    const commun = {
      // INCR atomique simulé : la valeur rendue est propre à chaque appel.
      reserverQuota: async () => ++compteur,
      reecrire,
    };
    const [r1, r2] = await Promise.all([
      executerFileReecritureCas(deps(commun)),
      executerFileReecritureCas(deps(commun)),
    ]);
    expect([r1.statut, r2.statut].sort()).toEqual(["quota", "reecrit"]);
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
