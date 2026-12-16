import { describe, expect, it, vi } from "vitest";

import { misesAJourGoogleDans } from "../calendrier-google";
import { causeProbable, lireObjectifs, type LecteurObjectifs } from "../objectifs";
import { OBJECTIFS } from "../../objectifs/cibles";

// Fin de fenêtre : 2027-01-22 (vendredi). Semaines entières (lundi → dimanche) de la fenêtre
// 2026-12-26 → 2027-01-22 : 28/12, 04/01, 11/01 (la semaine du 18/01 finit le 24 : coupée).
const MAINTENANT = new Date("2027-01-25T10:00:00Z");
const LUNDIS = ["2026-12-28", "2027-01-04", "2027-01-11"];

function db(sur: Partial<Record<string, unknown>> = {}): LecteurObjectifs {
  return {
    gscPageJour: {
      aggregate: vi.fn().mockResolvedValue({
        _sum: { clics: null, impressions: null, positionSum: null },
      }),
    },
    rendezVousArrivee: {
      findFirst: vi.fn().mockResolvedValue(null),
      count: vi.fn().mockResolvedValue(0),
    },
    geoPanelReponse: { count: vi.fn().mockResolvedValue(0) },
    contentGenConfig: { findUnique: vi.fn().mockResolvedValue(null) },
    ...sur,
  } as unknown as LecteurObjectifs;
}

const ligne = async (d: LecteurObjectifs, cle: string) =>
  (await lireObjectifs(d, MAINTENANT)).lignes.find((l) => l.cle === cle)!;

const ANTERIEURE = "2026-12-21";
const bing = (semaines: string[], clics = 100) => ({
  bingPageSemaine: {
    findMany: vi.fn().mockImplementation(async ({ where, orderBy }) => {
      if (!where && orderBy) {
        const t = [...semaines].sort();
        return t.slice(0, 1).map((s) => ({ semaine: new Date(`${s}T00:00:00Z`) }));
      }
      const demandees = (where.semaine.in as Date[]).map((x) => x.toISOString().slice(0, 10));
      return semaines
        .filter((s) => demandees.includes(s))
        .map((s) => ({ semaine: new Date(`${s}T00:00:00Z`), clics }));
    }),
  },
});

describe("lireBingClics (via lireObjectifs)", () => {
  it("semaines entières toutes présentes : somme ramenée à 4 semaines", async () => {
    const b = await ligne(db(bing([ANTERIEURE, ...LUNDIS])), "bing-clics");
    expect(b.actuelle).toBe(400); // 3 × 100 × 28 / 21
  });
  it("la plus ancienne semaine du relevé est peut-être partielle : elle ne compte pas comme complète", async () => {
    const b = await ligne(db(bing(LUNDIS)), "bing-clics");
    expect(b.actuelle).toBeNull();
    expect(b.feu).toBe("indisponible");
  });
  it("une semaine manquante : indisponible, jamais une somme partielle", async () => {
    const b = await ligne(db(bing([ANTERIEURE, "2026-12-28", "2027-01-11"])), "bing-clics");
    expect(b.actuelle).toBeNull();
    expect(b.feu).toBe("indisponible");
  });
  it("la semaine coupée par la fin de fenêtre ne compte pas", async () => {
    const avec = await ligne(db(bing([ANTERIEURE, ...LUNDIS, "2027-01-18"])), "bing-clics");
    expect(avec.actuelle).toBe(400);
  });
  it("relevé qui ne remonte pas assez loin : fenêtres anciennes indisponibles, pas « recule »", async () => {
    const b = await ligne(db(bing(LUNDIS)), "bing-clics");
    expect(b.il28).toBeNull();
    expect(b.tendance).toBe("inconnue");
  });
  it("table absente : indisponible", async () => {
    expect((await ligne(db(), "bing-clics")).actuelle).toBeNull();
  });
});

const apparences = (
  lignes: Array<{ date: string; apparence: string; clics: number }>,
  fin: string,
  extra: Record<string, unknown> = {},
) => ({
  contentGenConfig: {
    findUnique: vi.fn().mockResolvedValue({
      value: {
        calculeLe: "x",
        debut: "2026-10-22",
        fin,
        types: {
          web: {
            etat: "ok",
            parDate: true,
            lignes: lignes.map((l) => ({ ...l, impressions: 0 })),
            ...extra,
          },
        },
      },
    }),
  },
});

/** 60 jours de lignes à 10 clics/jour sauf la fenêtre récente, à 1 clic/jour (baisse de 90 %). */
function jours(depuis: string, nb: number, clics: (j: string) => number) {
  const sortie: Array<{ date: string; apparence: string; clics: number }> = [];
  for (let i = 0; i < nb; i++) {
    const d = new Date(Date.parse(`${depuis}T00:00:00Z`) + i * 86_400_000)
      .toISOString()
      .slice(0, 10);
    sortie.push({ date: d, apparence: "FAQ_RICH_RESULT", clics: clics(d) });
  }
  return sortie;
}

describe("lireResultatsEnrichis (via lireObjectifs)", () => {
  it("garde-fou : aucune mise à jour de Google dans la période du test", () => {
    expect(misesAJourGoogleDans("2026-11-25", "2027-01-31")).toEqual([]);
  });
  it("relevé daté du mardi précédent (3 jours avant la fin de fenêtre) : lu, décalé sur sa fin", async () => {
    const l = jours("2026-10-22", 90, (j) => (j >= "2026-12-23" ? 1 : 10));
    const r = await ligne(db(apparences(l, "2027-01-19")), "resultats-enrichis");
    expect(r.actuelle).toBe(1); // un type en baisse > 20 % sans mise à jour
  });
  it("relevé au jour même : lu aussi", async () => {
    const l = jours("2026-10-22", 93, () => 10);
    const r = await ligne(db(apparences(l, "2027-01-22")), "resultats-enrichis");
    expect(r.actuelle).toBe(0);
  });
  it("relevé vieux de plus de 7 jours : indisponible", async () => {
    const l = jours("2026-10-22", 80, () => 10);
    const r = await ligne(db(apparences(l, "2027-01-10")), "resultats-enrichis");
    expect(r.actuelle).toBeNull();
  });
  it("relevé tronqué : une fenêtre qui commence avant le plus ancien jour gardé est indisponible", async () => {
    // Seuls les 40 derniers jours restent : la fenêtre « avant » (56 jours) n'est plus couverte.
    const l = jours("2026-12-13", 40, () => 10);
    const r = await ligne(db(apparences(l, "2027-01-19", { tronque: true })), "resultats-enrichis");
    expect(r.actuelle).toBeNull();
  });
  it("cible atteinte (0 type en baisse) : aucune cause affichée", async () => {
    const l = jours("2026-10-22", 93, () => 10);
    const r = await ligne(db(apparences(l, "2027-01-22")), "resultats-enrichis");
    expect(r.actuelle).toBe(0);
    expect(r.cause).toBeNull();
  });
});

describe("causeProbable", () => {
  const def = OBJECTIFS.find((o) => o.cle === "clics")!;
  const alertes = [{ motif: "explore_non_indexe", avant: 10, apres: 20 }];
  it("ça recule, cible pas atteinte : une cause", () => {
    expect(causeProbable(def, "recule", alertes, false)?.texte).toMatch(/Cause probable/);
  });
  it("ça stagne mais cible atteinte : aucune cause", () => {
    expect(causeProbable(def, "stagne", alertes, true)).toBeNull();
    expect(causeProbable(def, "recule", alertes, true)).toBeNull();
  });
  it("ça progresse : aucune cause", () => {
    expect(causeProbable(def, "progresse", alertes, false)).toBeNull();
  });
});
