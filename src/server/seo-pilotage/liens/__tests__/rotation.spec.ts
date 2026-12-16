import { describe, expect, it } from "vitest";

import { alerteCouverture, lireCouverture } from "../couverture";
import {
  analyserMaillage,
  ETAT_VIDE,
  lotSuivant,
  passageLiens,
  type EtatLiens,
  type LecturePage,
  type StockageEtatLiens,
} from "../rotation";

const ENV = { LIENS_PILOTAGE_ENABLED: "true" };
const plan = (n: number) => Array.from({ length: n }, (_, i) => `/p${String(i).padStart(4, "0")}`);

function stockage(): StockageEtatLiens & { etat: EtatLiens } {
  const s = {
    etat: ETAT_VIDE,
    lire: async () => s.etat,
    ecrire: async (e: EtatLiens) => {
      s.etat = e;
    },
  };
  return s;
}

describe("liens/rotation", () => {
  it("3 passages de 300 sur 750 pages : aucun trou, aucun doublon, cycle bouclé", async () => {
    const p = plan(750);
    const st = stockage();
    const lues: string[] = [];
    const fin: boolean[] = [];
    for (let i = 0; i < 3; i++) {
      const r = await passageLiens({
        lirePlan: async () => p,
        lirePage: async (c) => {
          lues.push(c);
          return { statut: 200, liens: [] };
        },
        stockage: st,
        env: ENV,
      });
      expect(r.issue).toBe("fait");
      if (r.issue === "fait") fin.push(r.cycleBoucle);
    }
    expect(lues).toHaveLength(750);
    expect(new Set(lues).size).toBe(750);
    expect([...lues].sort()).toEqual(p);
    expect(fin).toEqual([false, false, true]);
    expect(st.etat.curseur).toBeNull();
  });

  it("le curseur suit un plan qui change", () => {
    const a = lotSuivant(["/a", "/b", "/c", "/d"], null, 2);
    expect(a).toEqual({ lot: ["/a", "/b"], curseurSuivant: "/b" });
    expect(lotSuivant(["/a", "/bb", "/c", "/d"], "/b", 2).lot).toEqual(["/bb", "/c"]);
  });

  it("éteint : saute avant toute lecture", async () => {
    let appels = 0;
    const r = await passageLiens({
      lirePlan: async () => (appels++, ["/a"]),
      lirePage: async () => null,
      stockage: stockage(),
      env: {},
    });
    expect(r).toEqual({ issue: "saute", motif: "liens_eteint" });
    expect(appels).toBe(0);
  });

  it("page illisible : non comptée comme vue", async () => {
    const st = stockage();
    const r = await passageLiens({
      lirePlan: async () => ["/a", "/b"],
      lirePage: async (c): Promise<LecturePage | null> =>
        c === "/a" ? null : { statut: 200, liens: [] },
      stockage: st,
      env: ENV,
    });
    expect(r.issue === "fait" && r.illisibles).toBe(1);
    expect(Object.keys(st.etat.pages)).toEqual(["/b"]);
  });
});

const v = (statut: number, cibles: string[] = []) => ({ vu: 1, statut, cibles });

describe("liens/analyserMaillage", () => {
  it("détecte une orpheline", () => {
    const pages = { "/fr": v(200, ["/fr/a"]), "/fr/a": v(200), "/fr/seule": v(200) };
    const r = analyserMaillage(Object.keys(pages), pages);
    expect(r.orphelines).toBe(1);
  });

  it("détecte profondeur > 3 et liens vers 3xx / 4xx", () => {
    const pages = {
      "/fr": v(200, ["/fr/1", "/fr/301", "/fr/404"]),
      "/fr/1": v(200, ["/fr/2"]),
      "/fr/2": v(200, ["/fr/3"]),
      "/fr/3": v(200, ["/fr/4"]),
      "/fr/4": v(200),
      "/fr/301": v(301),
      "/fr/404": v(404),
    };
    const r = analyserMaillage(Object.keys(pages), pages);
    expect(r.profondeurSup3).toBe(1);
    expect(r.versRedirection).toBe(1);
    expect(r.versErreur).toBe(1);
  });
});

describe("liens/couverture", () => {
  const J = 24 * 3_600_000;
  const now = 100 * J;
  it("calcule la couverture à 14 jours", () => {
    const pages = { "/a": v(200), "/b": v(200), "/c": v(200), "/d": v(200), "/e": v(200) };
    const p = {
      ...pages,
      "/a": { ...pages["/a"], vu: now - 1 * J },
      "/b": { ...pages["/b"], vu: now - 13 * J },
      "/c": { ...pages["/c"], vu: now - 15 * J },
    };
    const c = lireCouverture(["/a", "/b", "/c", "/d", "/e"], p, now);
    expect(c).toEqual({ plan: 5, couvertes: 2, taux: 0.4 });
  });

  it("alerte sous 80 %, pas à 80 %, pas sur plan vide", () => {
    expect(alerteCouverture({ plan: 10, couvertes: 7, taux: 0.7 })?.pourcent).toBe(70);
    expect(alerteCouverture({ plan: 10, couvertes: 8, taux: 0.8 })).toBeNull();
    expect(alerteCouverture({ plan: 0, couvertes: 0, taux: null })).toBeNull();
  });
});
