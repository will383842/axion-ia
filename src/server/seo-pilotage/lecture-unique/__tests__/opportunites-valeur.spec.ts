import { describe, expect, it } from "vitest";
import type { VueAujourdhui } from "../../ecran/aujourdhui";
import { construireAFaireMaintenant, phraseOpportunite } from "../a-faire-maintenant";
import {
  affichagesZoneParPage,
  classerOpportunitesParValeur,
  cheminDeCible,
  lireOpportunitesParValeur,
  type OpportunitePageValeur,
} from "../opportunites-valeur";

const l = (requete: string, chemin: string, impressions: number, position: number) => ({
  requete,
  chemin,
  impressions,
  positionSum: impressions * position,
});
const opp = (cible: string, detecteur = "a", priorite = 1) => ({ cible, detecteur, priorite });

describe("affichagesZoneParPage (position 5 à 20)", () => {
  it("ne compte que les requêtes en position 5-20, bornes incluses", () => {
    const m = affichagesZoneParPage([
      l("ia pme", "/fr/p", 100, 5),
      l("ia tpe", "/fr/p", 50, 20),
      l("ia eti", "/fr/p", 40, 4.9),
      l("ia grande", "/fr/p", 30, 20.1),
    ]);
    expect(m.get("/fr/p")).toBe(150);
  });

  it("écarte la marque, les mots interdits et les requêtes rares", () => {
    const m = affichagesZoneParPage([
      l("axion ia formation", "/fr/p", 100, 8),
      l("formation ia qualiopi", "/fr/p", 100, 8),
      l("rare", "/fr/p", 2, 8),
      l("ia pme", "/fr/p", 7, 8),
    ]);
    expect(m.get("/fr/p")).toBe(7);
  });

  it("ne met plus Grenoble de côté", () => {
    const m = affichagesZoneParPage([l("formation ia grenoble", "/fr/p", 100, 8)]);
    expect(m.get("/fr/p")).toBe(100);
  });

  it("regroupe `/x/` et `/x`", () => {
    const m = affichagesZoneParPage([l("ia pme", "/fr/p/", 10, 8), l("ia tpe", "/fr/p", 5, 8)]);
    expect(m.get("/fr/p")).toBe(15);
  });
});

describe("classerOpportunitesParValeur", () => {
  const affichages = new Map([
    ["/fr/a", 1000],
    ["/fr/b", 200],
    ["/fr/c", 5000],
  ]);

  it("avec la valeur G3 : classe par prospects estimés, pas par affichages", () => {
    const r = classerOpportunitesParValeur(
      [opp("/fr/a"), opp("/fr/b"), opp("/fr/c")],
      affichages,
      new Map([
        ["/fr/a", { prospectsParAffichage: 0.001 }], // 1
        ["/fr/b", { prospectsParAffichage: 0.05 }], // 10
      ]),
    );
    expect(r.map((x) => x.chemin)).toEqual(["/fr/b", "/fr/a", "/fr/c"]);
    expect(r[0]).toMatchObject({ prospectsEstimes: 10, estime: true });
    // /fr/c n'a pas de valeur G3 : derrière, classée par ses affichages, jamais mêlée aux prospects.
    expect(r[2]).toMatchObject({ prospectsEstimes: null, estime: false, affichagesZone: 5000 });
  });

  it("sans G3 : repli sur les affichages en zone ; sans affichage, priorité interne en dernier", () => {
    const r = classerOpportunitesParValeur(
      [opp("/fr/a"), opp("/fr/c"), opp("/fr/z", "e", 9), opp("/fr/y", "e", 2)],
      affichages,
      null,
    );
    expect(r.map((x) => x.chemin)).toEqual(["/fr/c", "/fr/a", "/fr/z", "/fr/y"]);
    expect(r.every((x) => x.prospectsEstimes === null)).toBe(true);
  });

  it("une valeur G3 sans affichage en zone n'invente pas de prospects", () => {
    const r = classerOpportunitesParValeur(
      [opp("/fr/z")],
      new Map(),
      new Map([["/fr/z", { prospectsParAffichage: 1 }]]),
    );
    expect(r[0]).toMatchObject({ prospectsEstimes: null, estime: false });
  });

  it("une ligne par page : plusieurs pistes (et pistes sur requête `#id`) se regroupent", () => {
    const r = classerOpportunitesParValeur(
      [opp("/fr/a", "a", 1), opp("/fr/a#12", "b", 5), opp("/fr/a", "a", 3)],
      affichages,
      null,
    );
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ nbPistes: 3, detecteurs: ["a", "b"], priorite: 5 });
    expect(cheminDeCible("/fr/a#12")).toBe("/fr/a");
  });
});

describe("lireOpportunitesParValeur", () => {
  function db(over: Record<string, unknown> = {}) {
    return {
      seoOpportunite: {
        // Les lectures des « jamais affichées » (`f`) et des signalements ne trouvent rien ici.
        findMany: async (a: { where: { detecteur: { in?: string[]; contains?: string } } }) => {
          const semaine = new Date("2026-12-07T00:00:00Z");
          const { in: parmi, contains } = a.where.detecteur;
          return parmi || contains
            ? []
            : [
                { semaine, cible: "/fr/p", detecteur: "a", priorite: 2, details: { motif: "x" } },
                {
                  semaine,
                  cible: "/fr/q",
                  detecteur: "d",
                  priorite: 9,
                  details: { kind: "fusion" },
                },
              ];
        },
      },
      gscPageRequeteJour: {
        groupBy: async () => [
          { requeteId: 1, chemin: "/fr/p", _sum: { impressions: 40, positionSum: 40 * 8 } },
        ],
      },
      gscRequete: { findMany: async () => [{ id: 1, texte: "ia pme" }] },
      ...over,
    } as never;
  }

  it("exclut les signalements et valorise la page avec la valeur G3 fournie", async () => {
    const r = await lireOpportunitesParValeur(db(), new Date("2026-12-08T10:00:00Z"), {
      valeurs: new Map([["/fr/p", { prospectsParAffichage: 0.05 }]]),
    });
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({
      chemin: "/fr/p",
      affichagesZone: 40,
      prospectsEstimes: 2,
      estime: true,
    });
  });

  it("sans piste ouverte : ne lit pas Google et rend une liste vide", async () => {
    const r = await lireOpportunitesParValeur(
      db({
        seoOpportunite: { findMany: async () => [] },
        gscPageRequeteJour: {
          groupBy: async () => {
            throw new Error("ne doit pas être lu");
          },
        },
      }),
      new Date(),
    );
    expect(r).toEqual([]);
  });

  it("source illisible : l'erreur remonte, jamais un classement par défaut", async () => {
    await expect(
      lireOpportunitesParValeur(
        db({
          gscPageRequeteJour: {
            groupBy: async () => {
              throw new Error("panne");
            },
          },
        }),
        new Date(),
      ),
    ).rejects.toThrow("panne");
  });
});

describe("« À faire maintenant » avec les opportunités", () => {
  const vue = (problemes: number): Pick<VueAujourdhui, "problemes" | "aValider"> => ({
    problemes: Array.from({ length: problemes }, (_, i) => ({
      id: `p${i}`,
      titre: `Problème ${i}`,
      quoiFaire: "x",
      lien: null,
    })),
    aValider: { etat: "ok", phrase: "", lignes: [] } as never,
  });
  const page = (chemin: string, o: Partial<OpportunitePageValeur> = {}): OpportunitePageValeur => ({
    chemin,
    nbPistes: 2,
    detecteurs: ["a"],
    affichagesZone: 1200,
    prospectsEstimes: null,
    estime: false,
    priorite: 1,
    ...o,
  });

  it("les pistes suivent les problèmes, dans l'ordre reçu (déjà classé par valeur)", () => {
    const r = construireAFaireMaintenant(vue(1), 3, [page("/fr/a"), page("/fr/b")]);
    expect(r.lignes.map((x) => x.id)).toEqual(["p0", "opportunite-/fr/a", "opportunite-/fr/b"]);
    expect(r.lignes[1]!.nature).toBe("opportunite");
    expect(r.autres).toBe(0);
  });

  it("la meilleure piste garde une ligne même quand les problèmes remplissent la liste", () => {
    const r = construireAFaireMaintenant(vue(5), 3, [page("/fr/a"), page("/fr/b")]);
    expect(r.lignes).toHaveLength(3);
    expect(r.lignes.at(-1)!.id).toBe("opportunite-/fr/a");
    expect(r.autres).toBe(4);
  });

  it("sans piste, comportement inchangé", () => {
    const r = construireAFaireMaintenant(vue(5));
    expect(r.lignes.map((x) => x.id)).toEqual(["p0", "p1", "p2"]);
    expect(r.autres).toBe(2);
    expect(r.opportunitesIllisibles).toBe(false);
  });

  it("pistes illisibles : signalé, jamais un classement par défaut", () => {
    const r = construireAFaireMaintenant(vue(0), 3, null);
    expect(r.opportunitesIllisibles).toBe(true);
    expect(r.lignes).toEqual([]);
  });

  it("phrase : valeur « estimé » seulement avec G3, sinon des affichages sans les appeler prospects", () => {
    expect(phraseOpportunite(page("/fr/a", { prospectsEstimes: 6.2, estime: true }))).toBe(
      "/fr/a : 2 pistes d'amélioration, ≈ 6 prospects en jeu (estimé).",
    );
    expect(phraseOpportunite(page("/fr/a", { prospectsEstimes: 1.2, estime: true }))).toContain(
      "moins de 3 prospects",
    );
    const sans = phraseOpportunite(page("/fr/a"));
    expect(sans).toContain("affichages en position 5 à 20");
    expect(sans).toContain("non estimée");
  });
});
