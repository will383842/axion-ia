/**
 * IndexNow : signaler les adresses retirées du plan du site (P-bing-4).
 */
import { describe, it, expect } from "vitest";
import {
  PLAFOND_RETIREES,
  adressesRetirees,
  appliquerRetirees,
  choisirRetirees,
  choisirUrlsAEnvoyer,
  etatVide,
  lireEtat,
  retenirParCodeHttp,
  retireesEnAttente,
  type EtatEnvois,
} from "@/lib/seo/indexnow-delta";

const NOW = new Date("2026-12-16T02:00:00Z");
const u = (i: number) => `https://axion-ia.com/p/${i}`;
const plan = (n: number) => Array.from({ length: n }, (_, i) => u(i));
const avecPlan = (p: string[], envoyees: Record<string, string> = {}): EtatEnvois => ({
  ...etatVide(),
  planPrecedent: p,
  retireesEnvoyees: envoyees,
});

describe("adressesRetirees", () => {
  it("diff simple : présentes hier, absentes aujourd'hui", () => {
    expect(adressesRetirees(["a", "b", "c"], ["b", "d"])).toEqual(["a", "c"]);
  });
});

describe("choisirRetirees", () => {
  it("cache absent : aucune retirée", () => {
    const r = choisirRetirees(null, plan(10));
    expect(r.sansReference).toBe(true);
    expect(r.candidates).toEqual([]);
    expect(choisirRetirees(etatVide(), plan(10)).candidates).toEqual([]);
  });

  it("chute de plus de 20 % : rien à envoyer, alerte", () => {
    const r = choisirRetirees(avecPlan(plan(100)), plan(79));
    expect(r.chute).toBe(true);
    expect(r.candidates).toEqual([]);
  });

  it("chute d'exactement 20 % : pas d'alerte", () => {
    const r = choisirRetirees(avecPlan(plan(100)), plan(80));
    expect(r.chute).toBe(false);
    expect(r.candidates).toHaveLength(20);
  });

  it("déjà envoyée : exclue", () => {
    const r = choisirRetirees(avecPlan(plan(10), { [u(9)]: "2026-12-15" }), plan(9));
    expect(r.candidates).toEqual([]);
  });
});

describe("retenirParCodeHttp", () => {
  it("garde 404, 410, 301 ; écarte 200 et 500", () => {
    const codes = new Map([
      ["a", 404],
      ["b", 410],
      ["c", 301],
      ["d", 200],
      ["e", 500],
      ["g", 308],
    ]);
    expect(retenirParCodeHttp(["a", "b", "c", "d", "e", "f", "g"], codes)).toEqual([
      "a",
      "b",
      "c",
      "g",
    ]);
  });

  it("plafond 300", () => {
    const l = plan(500);
    const codes = new Map(l.map((x) => [x, 410] as [string, number]));
    expect(retenirParCodeHttp(l, codes)).toHaveLength(PLAFOND_RETIREES);
    expect(PLAFOND_RETIREES).toBe(300);
  });
});

describe("appliquerRetirees", () => {
  it("mémorise les envoyées, compte le quota, oublie l'adresse revenue", () => {
    const e = avecPlan(plan(5), { [u(1)]: "2026-12-10", [u(4)]: "2026-12-11" });
    const apres = appliquerRetirees(e, [u(0), u(1), u(2)], [u(3)], true, false, NOW);
    expect(apres.retireesEnvoyees).toEqual({ [u(3)]: "2026-12-16", [u(4)]: "2026-12-11" });
    expect(apres.quota["2026-12-16"]).toBe(1);
    expect(apres.planPrecedent).toEqual([u(0), u(1), u(2)]);
  });

  it("lot refusé : rien de mémorisé (redonné demain)", () => {
    const apres = appliquerRetirees(avecPlan(plan(3)), plan(2), [u(2)], false, false, NOW);
    expect(apres.retireesEnvoyees).toEqual({});
    expect(apres.quota["2026-12-16"]).toBeUndefined();
  });

  it("chute : le plan d'hier reste la référence", () => {
    const apres = appliquerRetirees(avecPlan(plan(10)), plan(2), [], false, true, NOW);
    expect(apres.planPrecedent).toHaveLength(10);
  });

  it("plafond commun : les retirées réduisent la place des pages modifiées", () => {
    const modifiees = Array.from({ length: 50 }, (_, i) => ({
      loc: `https://axion-ia.com/m/${i}`,
      lastmod: "2026-12-16T00:00:00Z",
    }));
    const choix = choisirUrlsAEnvoyer(modifiees, etatVide(), NOW, 1000 - 980);
    expect(choix.aEnvoyer).toHaveLength(20);
  });

  it("l'état survit à la sérialisation", () => {
    const e = avecPlan(plan(3), { [u(0)]: "2026-12-15" });
    const relu = lireEtat(JSON.stringify(e));
    expect(relu?.planPrecedent).toEqual(plan(3));
    expect(relu?.retireesEnvoyees).toEqual({ [u(0)]: "2026-12-15" });
  });
});

describe("retirée non signalée : gardée en attente (deux passages)", () => {
  it("lot refusé, au-delà du plafond, HEAD 500 ou -1 : redonnée le lendemain ; 200 abandonnée", () => {
    const hier = avecPlan(plan(30));
    const courant = plan(25);
    const j1 = choisirRetirees(hier, courant, NOW);
    expect(j1.candidates).toEqual([u(25), u(26), u(27), u(28), u(29)]);
    const codes = new Map([
      [u(25), 410],
      [u(26), 500],
      [u(27), -1],
      [u(28), 200],
    ]);
    // u(25) vérifiée mais lot refusé ; u(29) jamais vérifiée (plafond).
    const attente = retireesEnAttente(j1.candidates, codes, [u(25)], false);
    expect(attente).toEqual([u(25), u(26), u(27), u(29)]);
    const apres = appliquerRetirees(hier, courant, [u(25)], false, false, NOW, attente);
    const j2 = choisirRetirees(apres, courant, new Date("2026-12-17T02:00:00Z"));
    expect(j2.candidates).toEqual([u(25), u(26), u(27), u(29)]);
  });

  it("signalée et acceptée : sort de l'attente", () => {
    expect(retireesEnAttente([u(25), u(26)], new Map([[u(25), 404]]), [u(25)], true)).toEqual([
      u(26),
    ]);
  });
});

describe("chute du plan : référence figée au plus 3 jours", () => {
  const jour = (n: number) => new Date(`2026-12-${String(16 + n)}T02:00:00Z`);
  it("chute stable 3 jours : nouveau plan accepté, retirées à signaler comprises", () => {
    let etat = avecPlan(plan(100));
    const courant = plan(50);
    for (const n of [0, 1, 2]) {
      const c = choisirRetirees(etat, courant, jour(n));
      expect(c.chute).toBe(true);
      expect(c.candidates).toEqual([]);
      etat = appliquerRetirees(etat, courant, [], false, true, jour(n));
      expect(etat.planPrecedent).toHaveLength(100);
    }
    const c = choisirRetirees(etat, courant, jour(3));
    expect(c.chute).toBe(false);
    expect(c.chuteAcceptee).toBe(true);
    expect(c.candidates).toHaveLength(50);
    const apres = appliquerRetirees(etat, courant, c.candidates.slice(0, 2), true, false, jour(3));
    expect(apres.planPrecedent).toHaveLength(50);
    expect(apres.chuteDepuis).toBeUndefined();
  });

  it("taille instable : le compteur repart", () => {
    let etat = avecPlan(plan(100));
    etat = appliquerRetirees(etat, plan(50), [], false, true, jour(0));
    etat = appliquerRetirees(etat, plan(30), [], false, true, jour(2));
    expect(etat.chuteDepuis).toEqual({ jour: "2026-12-18", taille: 30 });
    expect(choisirRetirees(etat, plan(30), jour(3)).chute).toBe(true);
  });

  it("l'état de chute survit à la sérialisation", () => {
    const e = { ...avecPlan(plan(3)), chuteDepuis: { jour: "2026-12-16", taille: 2 } };
    expect(lireEtat(JSON.stringify(e))?.chuteDepuis).toEqual({ jour: "2026-12-16", taille: 2 });
  });
});
