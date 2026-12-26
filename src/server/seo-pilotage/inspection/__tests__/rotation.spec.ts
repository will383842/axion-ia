import { describe, expect, it, vi } from "vitest";

import type { CandidatInspection } from "../priorites";
import {
  champsDifferents,
  executerRotation,
  PAUSE_PANNE_MS,
  RECUL_MS,
  type DepsRotation,
  type LigneInspection,
} from "../rotation";
import type { MagasinQuota } from "../quota";

const MAINTENANT = new Date("2026-11-27T05:00:00Z");

function quotaEnMemoire(): MagasinQuota {
  const etat = new Map<string, Record<string, number>>();
  return {
    reserver: async (cle, usage, n, plafondUsage, plafondTotal) => {
      const h = etat.get(cle) ?? {};
      const total = Object.values(h).reduce((a, b) => a + b, 0);
      const deja = h[usage] ?? 0;
      const accorde = Math.max(0, Math.min(n, plafondUsage - deja, plafondTotal - total));
      h[usage] = deja + accorde;
      etat.set(cle, h);
      return accorde;
    },
  };
}

const jamais = (chemin: string): CandidatInspection => ({
  chemin,
  modifieLe: null,
  derniereInspection: null,
  impressions14: 10,
  impressionsPrecedentes14: 10,
  noindex: false,
});

function deps(
  candidats: CandidatInspection[],
  surcharge: Partial<DepsRotation> = {},
): DepsRotation & { ecrites: LigneInspection[]; attentes: number[]; vus: string[] } {
  const ecrites: LigneInspection[] = [];
  const attentes: number[] = [];
  const vus: string[] = [];
  return {
    ecrites,
    attentes,
    vus,
    magasinQuota: quotaEnMemoire(),
    maintenant: () => MAINTENANT,
    attendre: async (ms) => void attentes.push(ms),
    chargerCandidats: async () => candidats,
    derniereLigne: async () => null,
    ecrireLigne: async (l) => void ecrites.push(l),
    marquerVue: async (chemin) => void vus.push(chemin),
    inspecter: async () => ({
      etat: "ok",
      resultat: {
        verdict: "PASS",
        couverture: "Submitted and indexed",
        canoniqueGoogle: "https://axion-ia.com/fr/a",
        canoniqueDeclaree: "https://axion-ia.com/fr/a",
        dernierPassageRobot: new Date("2026-11-25T00:00:00Z"),
      },
    }),
    ...surcharge,
  };
}

describe("rotation d'inspection", () => {
  it("écrit une ligne pour une page jamais vue, et marque la page vue", async () => {
    const d = deps([jamais("/fr/a")]);
    const r = await executerRotation(d);
    expect(r).toMatchObject({ inspectees: 1, ecrites: 1, inchangees: 0, arret: "fini" });
    expect(d.ecrites[0]).toMatchObject({ chemin: "/fr/a", verdict: "PASS" });
    expect(d.vus).toEqual(["/fr/a"]);
  });

  it("n'écrit PAS de ligne quand rien n'a changé, mais marque quand même la page vue", async () => {
    const d = deps([jamais("/fr/a")], {
      derniereLigne: async () => ({
        verdict: "PASS",
        couverture: "Submitted and indexed",
        canoniqueGoogle: "https://axion-ia.com/fr/a",
        canoniqueDeclaree: "https://axion-ia.com/fr/a",
        dernierPassageRobot: new Date("2026-11-25T00:00:00Z"),
      }),
    });
    const r = await executerRotation(d);
    expect(r).toMatchObject({ inspectees: 1, ecrites: 0, inchangees: 1 });
    expect(d.ecrites).toHaveLength(0);
    expect(d.vus).toEqual(["/fr/a"]);
  });

  it("écrit si un seul champ change (le passage du robot)", async () => {
    const d = deps([jamais("/fr/a")], {
      derniereLigne: async () => ({
        verdict: "PASS",
        couverture: "Submitted and indexed",
        canoniqueGoogle: "https://axion-ia.com/fr/a",
        canoniqueDeclaree: "https://axion-ia.com/fr/a",
        dernierPassageRobot: new Date("2026-11-01T00:00:00Z"),
      }),
    });
    expect((await executerRotation(d)).ecrites).toBe(1);
  });

  it("champsDifferents compare dates par instant et null à null", () => {
    const base: Omit<LigneInspection, "chemin"> = {
      verdict: null,
      couverture: null,
      canoniqueGoogle: null,
      canoniqueDeclaree: null,
      dernierPassageRobot: new Date("2026-11-25T00:00:00Z"),
    };
    expect(
      champsDifferents(base, { ...base, dernierPassageRobot: new Date("2026-11-25T00:00:00Z") }),
    ).toBe(false);
    expect(champsDifferents(base, { ...base, verdict: "FAIL" })).toBe(true);
    expect(champsDifferents(null, base)).toBe(true);
  });

  it("s'arrête au plafond de la rotation : 1 000 appels au plus", async () => {
    const liste = Array.from({ length: 1600 }, (_, i) => jamais(`/fr/p${i}`));
    const inspecter = vi.fn(async () => ({ etat: "ok" as const, resultat: { verdict: "PASS" } }));
    const d = deps(liste, { inspecter: inspecter as never });
    const r = await executerRotation(d);
    expect(inspecter).toHaveBeenCalledTimes(1000);
    expect(r).toMatchObject({ inspectees: 1000, arret: "quota_jour" });
  });

  it("le quota déjà entamé réduit d'autant la rotation", async () => {
    const liste = Array.from({ length: 50 }, (_, i) => jamais(`/fr/p${i}`));
    const d = deps(liste);
    await d.magasinQuota.reserver(
      "gsc:inspection:quota:axion-ia.com:2026-11-26",
      "rotation",
      980,
      1000,
      1800,
    );
    const r = await executerRotation(d);
    expect(r.inspectees).toBe(20);
    expect(r.arret).toBe("quota_jour");
  });

  it("débit ≤ 300 par minute : au moins 200 ms entre deux appels", async () => {
    const d = deps([jamais("/fr/a"), jamais("/fr/b"), jamais("/fr/c")]);
    await executerRotation(d);
    expect(d.attentes.length).toBeGreaterThanOrEqual(2);
    for (const ms of d.attentes) expect(ms).toBeGreaterThanOrEqual(200);
  });

  it("quota Google atteint pour de bon : reculs de plus en plus longs, puis arrêt propre du passage", async () => {
    const inspecter = vi
      .fn()
      .mockResolvedValueOnce({ etat: "ok", resultat: { verdict: "PASS" } })
      .mockResolvedValue({ etat: "quota" });
    const d = deps(
      Array.from({ length: 30 }, (_, i) => jamais(`/fr/p${i}`)),
      { inspecter: inspecter as never },
    );
    const r = await executerRotation(d);
    expect(r).toMatchObject({ inspectees: 1, arret: "quota_google" });
    expect(d.attentes.filter((ms) => ms >= RECUL_MS)).toEqual([5_000, 10_000, 20_000, 40_000]);
    // Une page refusée pour quota n'est jamais tenue pour vue : elle reste due.
    expect(d.vus).toHaveLength(1);
  });

  it("identifiants absents : un seul appel, arrêt du passage", async () => {
    const inspecter = vi.fn().mockResolvedValue({ etat: "identifiants_absents" });
    const d = deps([jamais("/fr/a"), jamais("/fr/b")], { inspecter: inspecter as never });
    const r = await executerRotation(d);
    expect(inspecter).toHaveBeenCalledTimes(1);
    expect(r.arret).toBe("identifiants_absents");
  });

  it("une page en erreur est comptée, ne s'écrit pas, et ne bloque pas les suivantes", async () => {
    const inspecter = vi
      .fn()
      .mockResolvedValueOnce({ etat: "erreur" })
      .mockResolvedValue({ etat: "ok", resultat: { verdict: "PASS" } });
    const d = deps([jamais("/fr/a"), jamais("/fr/b")], { inspecter: inspecter as never });
    const r = await executerRotation(d);
    expect(r).toMatchObject({ inspectees: 1, echecs: 1, arret: "fini" });
    // la page en erreur est aussi marquée vue : elle ne reviendra pas en tête demain
    expect(d.vus).toEqual(["/fr/a", "/fr/b"]);
    expect(d.ecrites.map((l) => l.chemin)).toEqual(["/fr/b"]);
  });

  it("deux jours de suite avec les mêmes pages en erreur : la rotation ne reste pas bloquée", async () => {
    const memoire = new Map<string, Date>();
    const base = Array.from({ length: 12 }, (_, i) => jamais(`/fr/p${String(i).padStart(2, "0")}`));
    const mauvaises = new Set(["/fr/p00", "/fr/p01", "/fr/p02", "/fr/p03", "/fr/p04"]);
    const jour = async () => {
      const ok: string[] = [];
      const d = deps([], {
        chargerCandidats: async () =>
          base.map((c) => ({ ...c, derniereInspection: memoire.get(c.chemin) ?? null })),
        marquerVue: async (chemin, quand) => void memoire.set(chemin, quand),
        inspecter: (async (url: string) => {
          const chemin = url.replace("https://axion-ia.com", "");
          if (mauvaises.has(chemin)) return { etat: "erreur" };
          ok.push(chemin);
          return { etat: "ok", resultat: { verdict: "PASS" } };
        }) as never,
      });
      await executerRotation(d);
      return ok;
    };
    expect(await jour()).toEqual([]); // 5 erreurs de suite : arrêt
    expect((await jour()).length).toBe(7); // le lendemain elles sont écartées : le reste passe
  });

  it("5 erreurs de suite : arrêt (Google en panne)", async () => {
    const inspecter = vi.fn().mockResolvedValue({ etat: "erreur" });
    const d = deps(
      Array.from({ length: 20 }, (_, i) => jamais(`/fr/p${i}`)),
      { inspecter: inspecter as never },
    );
    const r = await executerRotation(d);
    expect(inspecter).toHaveBeenCalledTimes(5);
    expect(r.arret).toBe("erreurs_de_suite");
  });

  it("envoie à Google le chemin rendu par le site, pas sa forme normalisée", async () => {
    const inspecter = vi.fn().mockResolvedValue({ etat: "ok", resultat: { verdict: "PASS" } });
    await executerRotation(
      deps([{ ...jamais("/fr/ville-é"), cheminRendu: "/fr/Ville-%C3%A9" }], {
        inspecter: inspecter as never,
      }),
    );
    expect(inspecter).toHaveBeenCalledWith("https://axion-ia.com/fr/Ville-%C3%A9");
  });

  it("construit l'URL complète pour Google, sur le domaine du site", async () => {
    const inspecter = vi.fn().mockResolvedValue({ etat: "ok", resultat: { verdict: "PASS" } });
    await executerRotation(deps([jamais("/fr/a")], { inspecter: inspecter as never }));
    expect(inspecter).toHaveBeenCalledWith("https://axion-ia.com/fr/a");
  });
});

describe("défaut 531 : ce qui faisait échouer tout le passage", () => {
  const pages = (n: number) => Array.from({ length: n }, (_, i) => jamais(`/fr/p${i}`));

  it("une panne de base sur UNE page n'emporte pas les autres", async () => {
    let n = 0;
    const d = deps(pages(6), {
      derniereLigne: async () => {
        if (++n === 3) throw new Error("Server has closed the connection.");
        return null;
      },
    });
    const r = await executerRotation(d);
    expect(r).toMatchObject({ inspectees: 5, echecs: 1, arret: "fini" });
    expect(d.ecrites).toHaveLength(5);
    // La page fautive est marquée vue : elle ne revient pas en tête chaque jour.
    expect(d.vus).toHaveLength(6);
    expect(d.attentes).toContain(PAUSE_PANNE_MS);
  });

  it("Redis coupé un instant (quota illisible) : la page est passée sans interroger Google", async () => {
    const inspecter = vi.fn(async () => ({ etat: "ok" as const, resultat: { verdict: "PASS" } }));
    const d = deps(pages(3), { inspecter });
    const reserver = d.magasinQuota.reserver;
    let n = 0;
    const r = await executerRotation({
      ...d,
      magasinQuota: {
        reserver: async (...a) => {
          if (++n === 1) throw new Error("Connection is closed.");
          return reserver(...a);
        },
      },
    });
    expect(r).toMatchObject({ inspectees: 2, echecs: 1, arret: "fini" });
    expect(inspecter).toHaveBeenCalledTimes(2);
    expect(d.vus).toHaveLength(2);
  });

  it("base vraiment coupée : 5 pannes de suite, l'erreur remonte (échec visible, jamais un faux « fait »)", async () => {
    const inspecter = vi.fn(async () => ({ etat: "ok" as const, resultat: { verdict: "PASS" } }));
    const d = deps(pages(20), {
      inspecter,
      ecrireLigne: async () => {
        throw new Error("Can't reach database server");
      },
    });
    await expect(executerRotation(d)).rejects.toThrow("Can't reach database server");
    expect(inspecter).toHaveBeenCalledTimes(5);
  });

  it("table absente : l'erreur remonte tout de suite (le worker fait sauter la tâche)", async () => {
    const inspecter = vi.fn(async () => ({ etat: "ok" as const, resultat: { verdict: "PASS" } }));
    const d = deps(pages(3), {
      inspecter,
      derniereLigne: async () => {
        throw Object.assign(new Error("absente"), { code: "P2021" });
      },
    });
    await expect(executerRotation(d)).rejects.toThrow("absente");
    expect(inspecter).toHaveBeenCalledTimes(1);
  });

  it("arrêt du worker demandé : la page en cours est finie, aucune autre n'est commencée", async () => {
    let arret = false;
    const d = deps(pages(10), {
      marquerVue: async () => {
        arret = true;
      },
    });
    const inspecter = vi.fn(d.inspecter);
    const r = await executerRotation({ ...d, inspecter, arretDemande: () => arret });
    expect(r).toMatchObject({ inspectees: 1, arret: "arret_worker" });
    expect(d.ecrites).toHaveLength(1);
    expect(inspecter).toHaveBeenCalledTimes(1);
  });
});
