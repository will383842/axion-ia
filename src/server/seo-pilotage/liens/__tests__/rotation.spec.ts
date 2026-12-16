import { describe, expect, it } from "vitest";

import { alerteCouverture, lireCouverture } from "../couverture";
import {
  analyserMaillage,
  compacterEtat,
  deplierEtat,
  ETAT_VIDE,
  lotSuivant,
  LOTS_ECHEC_MAX,
  passageLiens,
  passagesNecessaires,
  type LecturePage,
  type StockageEtatLiens,
} from "../rotation";
import { PASSAGES_LIENS_PAR_JOUR } from "../../planification";

const ENV = { LIENS_PILOTAGE_ENABLED: "true" };
const plan = (n: number) => Array.from({ length: n }, (_, i) => `/p${String(i).padStart(4, "0")}`);

function stockage(echecEcriture = false) {
  const s = {
    brut: null as unknown,
    ecritures: 0,
    lire: async () => s.brut,
    ecrire: async (e: unknown) => {
      if (echecEcriture) throw new Error("https://secret.example/boom");
      s.ecritures++;
      s.brut = JSON.parse(JSON.stringify(e)); // ce qui est stocké passe par du JSON
    },
    get etat() {
      return deplierEtat(s.brut) ?? ETAT_VIDE;
    },
  };
  return s satisfies StockageEtatLiens & { etat: unknown };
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
    expect(st.etat.cycles).toBe(1);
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
    expect(st.etat.illisibles).toEqual(["/a"]);
  });
});

const v = (statut: number, cibles: string[] = []) => ({ vu: 1, statut, cibles });

describe("liens/rotation — plan entier, partiel, cibles hors plan", () => {
  const site =
    (liens: Record<string, string[]>, statuts: Record<string, number> = {}) =>
    async (c: string): Promise<LecturePage | null> =>
      c in statuts && statuts[c]! >= 300
        ? { statut: statuts[c]!, liens: [] }
        : { statut: 200, liens: liens[c] ?? [] };

  it("orpheline entre deux lots : null tant que tout le plan n'est pas lu, puis le vrai décompte", async () => {
    // /fr cite /fr/a et /fr/b ; /fr/c n'est citée par personne. Lots de 2 : [/fr, /fr/a] puis [/fr/b, /fr/c].
    const liens = { "/fr": ["/fr/a", "/fr/b"], "/fr/a": [], "/fr/b": ["/fr/a"], "/fr/c": [] };
    const st = stockage();
    const deps = {
      lirePlan: async () => Object.keys(liens),
      lirePage: site(liens),
      stockage: st,
      taille: 2,
      env: ENV,
    };
    const un = await passageLiens(deps);
    expect(un.issue === "fait" && un.resume.orphelines).toBeNull();
    expect(un.issue === "fait" && un.resume.profondeurSup3).toBeNull();
    const deux = await passageLiens(deps);
    expect(deux.issue === "fait" && deux.resume.orphelines).toBe(1);
    expect(deux.issue === "fait" && deux.resume.profondeurSup3).toBe(0);
    expect(deux.issue === "fait" && deux.resume.partiel).toBe(false);
  });

  it("cible hors plan en 404 : sondée, comptée à part, gardée au passage suivant", async () => {
    const liens = { "/fr": ["/fr/a", "/fr/hors"], "/fr/a": ["/fr/hors"] };
    const st = stockage();
    const sondees: string[] = [];
    const lirePage = async (c: string) => {
      if (c === "/fr/hors") {
        sondees.push(c);
        return { statut: 404, liens: [] };
      }
      return { statut: 200, liens: liens[c as keyof typeof liens] ?? [] };
    };
    const base = { lirePlan: async () => ["/fr", "/fr/a"], lirePage, stockage: st, env: ENV };
    const r = await passageLiens({ ...base, taille: 1 });
    expect(r.issue === "fait" && r.sondesHors).toBe(1);
    const r2 = await passageLiens({ ...base, taille: 1 });
    expect(r2.issue === "fait" && r2.resume.versErreur).toBe(2);
    expect(r2.issue === "fait" && r2.resume.horsNonSondees).toBe(0);
    // Gardée à part : pas dans `pages`, et pas purgée par le retrait des pages sorties du plan.
    expect(st.etat.hors["/fr/hors"]?.statut).toBe(404);
    expect(st.etat.pages["/fr/hors"]).toBeUndefined();
    expect(sondees).toHaveLength(1); // une seule sonde : la deuxième est encore fraîche
  });

  it("cible hors plan en 301 : comptée comme redirection", async () => {
    const st = stockage();
    const r = await passageLiens({
      lirePlan: async () => ["/fr"],
      lirePage: async (c) =>
        c === "/fr" ? { statut: 200, liens: ["/ancien"] } : { statut: 301, liens: [] },
      stockage: st,
      env: ENV,
    });
    expect(r.issue === "fait" && r.resume.versRedirection).toBe(1);
  });

  it("page illisible : résultat partiel, profondeur indisponible, orphelines comptées", async () => {
    const st = stockage();
    const r = await passageLiens({
      lirePlan: async () => ["/fr", "/fr/a", "/fr/b"],
      lirePage: async (c) =>
        c === "/fr/b" ? null : { statut: 200, liens: c === "/fr" ? ["/fr/a"] : [] },
      stockage: st,
      env: ENV,
    });
    expect(r.issue === "fait" && r.resume.partiel).toBe(true);
    expect(r.issue === "fait" && r.resume.illisibles).toBe(1);
    expect(r.issue === "fait" && r.resume.profondeurSup3).toBeNull();
    expect(r.issue === "fait" && r.resume.orphelines).toBe(0);
  });

  it("profondeur : null si la racine n'est pas lue, jamais 0", () => {
    const pages = { "/fr/a": v(200, ["/fr/b"]), "/fr/b": v(200) };
    const r = analyserMaillage(["/fr/a", "/fr/b"], pages);
    expect(r.profondeurSup3).toBeNull();
  });

  it("lot illisible : le curseur ne bouge pas, puis avance après LOTS_ECHEC_MAX essais", async () => {
    const p = ["/fr", "/fr/a", "/fr/b", "/fr/c"];
    const st = stockage();
    let casse = true;
    const deps = {
      lirePlan: async () => p,
      lirePage: async (c: string) => (casse && c !== "/fr" ? null : { statut: 200, liens: [] }),
      stockage: st,
      taille: 2,
      env: ENV,
    };
    // Lot 1 = [/fr, /fr/a] : 1 échec sur 2 = pas plus de la moitié, il avance.
    await passageLiens(deps);
    expect(st.etat.curseur).toBe("/fr/a");
    // Lot 2 = [/fr/b, /fr/c] : 2 échecs sur 2.
    for (let i = 1; i < LOTS_ECHEC_MAX; i++) {
      const r = await passageLiens(deps);
      expect(r.issue === "fait" && r.curseurAvance).toBe(false);
      expect(st.etat.curseur).toBe("/fr/a");
      expect(st.etat.illisibles).not.toContain("/fr/b");
    }
    const dernier = await passageLiens(deps);
    expect(dernier.issue === "fait" && dernier.curseurAvance).toBe(true);
    expect(st.etat.illisibles).toEqual(expect.arrayContaining(["/fr/b", "/fr/c"]));
    casse = false;
  });

  it("échec d'écriture : « etat_non_ecrit », aucune URL relayée", async () => {
    const r = await passageLiens({
      lirePlan: async () => ["/fr"],
      lirePage: async () => ({ statut: 200, liens: [] }),
      stockage: stockage(true),
      env: ENV,
    });
    expect(r).toEqual({ issue: "saute", motif: "etat_non_ecrit" });
  });

  it("état stocké mal formé : « etat_illisible », on ne repart pas à zéro", async () => {
    const st = stockage();
    st.brut = { v: 1, autre: "chose" };
    let lus = 0;
    const r = await passageLiens({
      lirePlan: async () => ["/fr"],
      lirePage: async () => (lus++, { statut: 200, liens: [] }),
      stockage: st,
      env: ENV,
    });
    expect(r).toEqual({ issue: "saute", motif: "etat_illisible" });
    expect(lus).toBe(0);
  });

  it("état compact : aller-retour sans perte, chaque chemin écrit une seule fois", () => {
    const etat = {
      ...ETAT_VIDE,
      curseur: "/fr/a",
      debut: 120_000,
      cycles: 2,
      pages: {
        "/fr": { vu: 60_000, statut: 200, cibles: ["/fr/a", "/x"] },
        "/fr/a": { vu: 0, statut: 200, cibles: ["/fr"] },
      },
      hors: { "/x": { vu: 60_000, statut: 404 } },
      illisibles: ["/fr/b"],
    };
    const c = compacterEtat(etat);
    expect(c.t.filter((x) => x === "/fr")).toHaveLength(1);
    expect(JSON.stringify(c).split("/fr/a").length - 1).toBe(2); // curseur + table
    expect(deplierEtat(JSON.parse(JSON.stringify(c)))).toEqual(etat);
  });

  it("pas d'alerte de couverture avant la fin du premier cycle ; alerte ensuite si la couverture est basse", async () => {
    const p = plan(10);
    const st = stockage();
    let t = 0;
    const deps = {
      lirePlan: async () => p,
      lirePage: async () => ({ statut: 200, liens: [] }),
      stockage: st,
      taille: 2,
      maintenant: () => t,
      env: ENV,
    };
    const r = await passageLiens(deps); // 2/10 = 20 % : sous 80 %, mais premier cycle en cours
    expect(r.issue === "fait" && r.alerte).toBeNull();
    t = 15 * 24 * 3_600_000; // 14 jours passés : les lectures sont périmées, le cycle n'est toujours pas fini
    const r2 = await passageLiens(deps);
    expect(r2.issue === "fait" && r2.alerte?.code).toBe("liens_couverture_basse");
  });

  it("la cadence couvre tout le plan en 14 jours", () => {
    expect(PASSAGES_LIENS_PAR_JOUR * 14).toBeGreaterThanOrEqual(passagesNecessaires(17_629));
  });
});

describe("liens/analyserMaillage", () => {
  it("détecte une orpheline", () => {
    const pages = { "/fr": v(200, ["/fr/a"]), "/fr/a": v(200), "/fr/seule": v(200) };
    const r = analyserMaillage(Object.keys(pages), pages);
    expect(r.orphelines).toBe(1);
    expect(r.partiel).toBe(false);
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
    const fini = { cycleTermine: true, ageMs: 0 };
    expect(alerteCouverture({ plan: 10, couvertes: 7, taux: 0.7 }, fini)?.pourcent).toBe(70);
    expect(alerteCouverture({ plan: 10, couvertes: 8, taux: 0.8 }, fini)).toBeNull();
    expect(alerteCouverture({ plan: 0, couvertes: 0, taux: null }, fini)).toBeNull();
    const tot = { cycleTermine: false, ageMs: 13 * J };
    expect(alerteCouverture({ plan: 10, couvertes: 1, taux: 0.1 }, tot)).toBeNull();
    expect(
      alerteCouverture(
        { plan: 10, couvertes: 1, taux: 0.1 },
        { cycleTermine: false, ageMs: 14 * J },
      ),
    ).not.toBeNull();
  });
});
