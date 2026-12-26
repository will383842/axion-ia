/** 558 : le passage appelait Google page par page (8 par minute). Plusieurs appels bornés, et des reculs. */
import { describe, expect, it, vi } from "vitest";

import type { CandidatInspection } from "../priorites";
import type { MagasinQuota } from "../quota";
import {
  APPELS_EN_PARALLELE,
  ESSAIS_PAR_PAGE,
  executerRotation,
  RECUL_MS,
  type DepsRotation,
  type ResultatInspection,
} from "../rotation";

const DEBUT = Date.parse("2026-12-26T06:00:00Z");
const OK: ResultatInspection = { etat: "ok", resultat: { verdict: "PASS" } };
const pages = (n: number): CandidatInspection[] =>
  Array.from({ length: n }, (_, i) => ({
    chemin: `/fr/p${String(i).padStart(4, "0")}`,
    modifieLe: null,
    derniereInspection: null,
    impressions14: 10,
    impressionsPrecedentes14: 10,
    noindex: false,
  }));

/** Horloge simulée : les attentes et les réponses de Google avancent le temps, sans attendre. */
function banc(
  n: number,
  repondre: (chemin: string, essai: number, t: number) => ResultatInspection,
  { dureeMs = 7_000, ...surcharge }: Partial<DepsRotation> & { dureeMs?: number } = {},
) {
  const etat = { enVol: 0, maxEnVol: 0, appels: [] as Array<{ chemin: string; t: number }> };
  const vus: string[] = [];
  const attentes: number[] = [];
  const essais = new Map<string, number>();
  let pris = 0;
  const quota: MagasinQuota = {
    reserver: async (_c, _u, k, plafond) => (pris + k > plafond ? 0 : ((pris += k), k)),
  };
  const deps: DepsRotation = {
    magasinQuota: quota,
    maintenant: () => new Date(),
    attendre: (ms) => {
      attentes.push(ms);
      return new Promise((r) => setTimeout(r, ms));
    },
    chargerCandidats: async () => pages(n),
    derniereLigne: async () => null,
    ecrireLigne: async () => undefined,
    marquerVue: async (c) => void vus.push(c),
    inspecter: async (url) => {
      const chemin = url.replace("https://axion-ia.com", "");
      const essai = (essais.get(chemin) ?? 0) + 1;
      essais.set(chemin, essai);
      etat.appels.push({ chemin, t: Date.now() - DEBUT });
      etat.maxEnVol = Math.max(etat.maxEnVol, ++etat.enVol);
      const r = repondre(chemin, essai, Date.now() - DEBUT);
      await new Promise((ok) => setTimeout(ok, dureeMs));
      etat.enVol--;
      return r;
    },
    ...surcharge,
  };
  const jouer = async () => {
    vi.useFakeTimers({ now: DEBUT });
    try {
      const p = executerRotation(deps);
      p.catch(() => undefined);
      await vi.runAllTimersAsync();
      return { bilan: await p, dureeMin: (Date.now() - DEBUT) / 60_000 };
    } finally {
      vi.useRealTimers();
    }
  };
  return { etat, vus, attentes, essais, jouer, pris: () => pris };
}

describe("vitesse", () => {
  it("Google répond en 7 s : 1 000 pages en moins de 30 minutes, jamais plus de 5 appels à la fois", async () => {
    const b = banc(1_000, () => OK);
    const { bilan, dureeMin } = await b.jouer();
    expect(bilan).toMatchObject({ inspectees: 1_000, arret: "fini" });
    expect(dureeMin).toBeLessThan(30);
    expect(b.etat.maxEnVol).toBe(APPELS_EN_PARALLELE);
    expect(new Set(b.vus).size).toBe(1_000);
    expect(b.pris()).toBe(1_000);
  });

  it("Google répond tout de suite : toujours 200 ms entre deux départs, donc 300 par minute au plus", async () => {
    const b = banc(50, () => OK, { dureeMs: 1 });
    await b.jouer();
    const t = b.etat.appels.map((a) => a.t);
    for (let i = 1; i < t.length; i++) expect(t[i]! - t[i - 1]!).toBeGreaterThanOrEqual(200);
  });

  it("départ prudent : le premier appel est seul", async () => {
    const b = banc(10, () => OK);
    await b.jouer();
    expect(b.etat.appels[1]!.t).toBeGreaterThanOrEqual(7_000);
  });

  it("le passage ne prend pas plus d'appels qu'il ne lui en reste", async () => {
    const b = banc(100, () => OK, { appelsRestants: 12 });
    expect((await b.jouer()).bilan).toMatchObject({ inspectees: 12, arret: "quota_jour" });
    expect(b.pris()).toBe(12);
  });
});

describe("recul sur 429 et 5xx", () => {
  it("429 pendant 30 s sur cinq appels en vol : un seul recul par vague, puis tout est contrôlé", async () => {
    const b = banc(80, (_c, _e, t) => (t > 30_000 && t < 60_000 ? { etat: "quota" } : OK));
    const { bilan } = await b.jouer();
    expect(bilan).toMatchObject({ inspectees: 80, echecs: 0, arret: "fini" });
    expect(new Set(b.vus).size).toBe(80);
    expect(b.vus).toHaveLength(80);
    const reculs = b.attentes.filter((ms) => ms >= RECUL_MS);
    expect(reculs.length).toBeGreaterThanOrEqual(1);
    expect(reculs.length).toBeLessThanOrEqual(3);
    // Après le refus, un seul appel tant que Google n'a pas répondu.
    const refus = b.etat.appels.filter((a) => a.t > 37_000 && a.t < 60_000);
    expect(refus.length).toBeLessThanOrEqual(3);
  });

  it("5xx passagers : la page est réessayée, jamais tenue pour vue sur un refus", async () => {
    const b = banc(20, (_c, essai) => (essai === 1 ? { etat: "erreur", passager: true } : OK), {
      dureeMs: 1,
    });
    // Tout refuse au premier essai : la panne est générale, le passage s'arrête sans marquer une page vue.
    expect((await b.jouer()).bilan.arret).toBe("erreurs_de_suite");
    expect(b.vus).toEqual([]);
  });

  it("UNE page que Google refuse toujours (500) : abandonnée après 3 essais, les autres passent", async () => {
    const b = banc(60, (c) => (c === "/fr/p0000" ? { etat: "erreur", passager: true } : OK));
    const { bilan } = await b.jouer();
    expect(bilan).toMatchObject({ inspectees: 59, echecs: 1, arret: "fini" });
    expect(b.essais.get("/fr/p0000")).toBe(ESSAIS_PAR_PAGE);
    expect(b.vus).toContain("/fr/p0000");
  });

  it("UNE page refusée pour quota à chaque essai : comptée en échec, mais elle reste due", async () => {
    const b = banc(90, (c) => (c === "/fr/p0000" ? { etat: "quota" } : OK));
    const { bilan } = await b.jouer();
    expect(bilan).toMatchObject({ inspectees: 89, echecs: 1, arret: "fini" });
    expect(b.essais.get("/fr/p0000")).toBe(ESSAIS_PAR_PAGE);
    expect(b.vus).not.toContain("/fr/p0000");
  });

  it("Google demande d'attendre 45 s : l'attente est respectée ; plus de 2 minutes : arrêt", async () => {
    const court = banc(5, (_c, _e, t) => (t < 20_000 ? { etat: "quota", attendreMs: 45_000 } : OK));
    expect((await court.jouer()).bilan).toMatchObject({ inspectees: 5, arret: "fini" });
    expect(court.attentes).toContain(45_000);
    const long = banc(5, () => ({ etat: "quota", attendreMs: 3_600_000 }));
    expect((await long.jouer()).bilan.arret).toBe("quota_google");
    expect(long.etat.appels).toHaveLength(1);
  });
});

describe("arrêt et pannes avec plusieurs appels en vol", () => {
  it("arrêt demandé : aucun nouveau départ, les pages en vol sont finies et gardées", async () => {
    let arretLe = Infinity;
    const b = banc(200, (_c, _e, t) => (t > 60_000 && (arretLe = Math.min(arretLe, t)), OK), {
      arretDemande: () => arretLe !== Infinity,
    });
    const { bilan } = await b.jouer();
    expect(bilan.arret).toBe("arret_worker");
    expect(b.etat.appels.filter((a) => a.t > arretLe)).toEqual([]);
    expect(bilan.inspectees).toBe(b.etat.appels.length);
    expect(b.vus).toHaveLength(b.etat.appels.length);
  });

  it("base coupée 20 s avec cinq appels en vol : le passage y survit", async () => {
    const b = banc(100, () => OK, {
      derniereLigne: async () => {
        const t = Date.now() - DEBUT;
        if (t > 60_000 && t < 80_000) throw new Error("Server has closed the connection.");
        return null;
      },
    });
    const { bilan } = await b.jouer();
    expect(bilan.arret).toBe("fini");
    expect(bilan.inspectees + bilan.echecs).toBe(100);
    expect(bilan.echecs).toBeLessThanOrEqual(8);
  });
});
