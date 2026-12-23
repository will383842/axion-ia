import { describe, expect, it } from "vitest";
import {
  DERNIERE_VERIFICATION,
  ECART_MAX_VERIFICATION_JOURS,
  MISES_A_JOUR_GOOGLE,
} from "../../donnees/mises-a-jour-google";
import {
  detecterBaisses,
  evenementCoincide,
  phraseBaisse,
  type EvenementVisibilite,
  type JourClics,
} from "../baisse-expliquee";
import {
  JOURS_COURBE,
  completerJours,
  evenementsMisesEnLigne,
  evenementsReindexation,
  lireCalendrierGoogle,
  misesAJourGoogleDans,
} from "../calendrier-google";

const MS = 86_400_000;
const jourN = (n: number): string =>
  new Date(Date.UTC(2026, 0, 1) + n * MS).toISOString().slice(0, 10);
/** 14 jours : 10 clics par jour puis `apres` clics par jour. */
function serie(avant: number, apres: number): JourClics[] {
  return Array.from({ length: 14 }, (_, i) => ({ jour: jourN(i), clics: i < 7 ? avant : apres }));
}
const google: EvenementVisibilite = {
  genre: "google",
  debut: jourN(6),
  fin: jourN(10),
  libelle: "Mise à jour de fond de test",
};

describe("calendrier des mises à jour de Google (données versionnées)", () => {
  it("chaque entrée a des dates valides, dans l'ordre, et des identifiants uniques", () => {
    const ids = new Set<string>();
    for (const m of MISES_A_JOUR_GOOGLE) {
      expect(m.debut).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(m.fin).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(m.debut <= m.fin).toBe(true);
      expect(ids.has(m.id)).toBe(false);
      ids.add(m.id);
    }
    expect(DERNIERE_VERIFICATION).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("ne garde que celles qui touchent la période", () => {
    const r = misesAJourGoogleDans("2025-03-20", "2025-03-30");
    expect(r.map((e) => e.libelle)).toEqual(["Mise à jour de fond de mars 2025"]);
    expect(misesAJourGoogleDans("2023-01-01", "2023-01-31")).toEqual([]);
  });
});

describe("detecterBaisses / baisse expliquée", () => {
  it("une baisse de 50 % qui coïncide avec une mise à jour de Google est expliquée", () => {
    const b = detecterBaisses(serie(10, 5), [google]);
    expect(b).toHaveLength(1);
    expect(b[0]!.avant).toBe(70);
    expect(b[0]!.apres).toBe(35);
    expect(Math.round(b[0]!.variationPct)).toBe(-50);
    expect(b[0]!.causes).toEqual([google]);
    expect(phraseBaisse(b[0]!)).toContain("coïncide avec Mise à jour de fond de test");
    expect(phraseBaisse(b[0]!)).not.toMatch(/caus[ée]e? par/);
  });

  it("une baisse sans événement est rendue quand même, marquée sans cause connue", () => {
    const b = detecterBaisses(serie(10, 5), []);
    expect(b).toHaveLength(1);
    expect(b[0]!.causes).toEqual([]);
    expect(phraseBaisse(b[0]!)).toContain(
      "aucune mise à jour, mise en ligne ni ré-indexation connue",
    );
  });

  it("pas de baisse sous −20 %, ni sur une semaine d'avant trop pauvre (bruit)", () => {
    expect(detecterBaisses(serie(10, 9), [google])).toEqual([]);
    expect(detecterBaisses(serie(2, 0), [google])).toEqual([]);
  });

  it("un jour non reçu n'est jamais compté comme un zéro : la semaine n'est pas comparée", () => {
    const s = serie(10, 5).map((j, i) => (i === 9 ? { ...j, clics: null } : j));
    expect(detecterBaisses(s, [google])).toEqual([]);
  });

  it("un événement juste avant la semaine compte (marge), un événement trop ancien non", () => {
    const tot: EvenementVisibilite = { ...google, debut: jourN(2), fin: jourN(4) };
    const loin: EvenementVisibilite = { ...google, debut: jourN(0), fin: jourN(1) };
    expect(evenementCoincide(tot, jourN(7), jourN(13))).toBe(true);
    expect(evenementCoincide(loin, jourN(7), jourN(13))).toBe(false);
  });

  it("mise en ligne et ré-indexation sont des causes comme les autres", () => {
    const site = evenementsMisesEnLigne([new Date(`${jourN(8)}T09:00:00Z`)]);
    const idx = evenementsReindexation([jourN(9)], [3]);
    const b = detecterBaisses(serie(10, 5), [...site, ...idx]);
    expect(b[0]!.causes.map((c) => c.genre)).toEqual(["site", "indexation"]);
  });
});

describe("événements du site", () => {
  it("regroupe les changements publiés par jour et accorde le pluriel", () => {
    const e = evenementsMisesEnLigne([
      new Date("2026-02-01T08:00:00Z"),
      new Date("2026-02-01T20:00:00Z"),
      new Date("2026-02-03T08:00:00Z"),
    ]);
    expect(e.map((x) => [x.debut, x.libelle])).toEqual([
      ["2026-02-01", "Mise en ligne du site (2 changements publiés)"],
      ["2026-02-03", "Mise en ligne du site (1 changement publié)"],
    ]);
  });

  it("ignore les jours sans envoi de ré-indexation", () => {
    expect(
      evenementsReindexation(["2026-02-01", "2026-02-02"], [0, 2]).map((x) => x.debut),
    ).toEqual(["2026-02-02"]);
  });

  it("complète les jours manquants par null (jamais 0)", () => {
    expect(completerJours(["a", "b"], [{ jour: "a", clics: 4 }])).toEqual([
      { jour: "a", clics: 4 },
      { jour: "b", clics: null },
    ]);
  });
});

describe("lireCalendrierGoogle (lecture seule, source unique)", () => {
  const maintenant = new Date("2026-12-08T10:00:00Z");
  function base(over: Record<string, unknown> = {}) {
    const groupBy = async () => [
      { date: new Date("2026-12-07T00:00:00Z"), _sum: { clics: 12, impressions: 300 } },
    ];
    return {
      gscPageJour: { groupBy },
      seoModification: {
        findMany: async () => [{ appliqueeLe: new Date("2026-12-05T10:00:00Z") }],
      },
      generationLog: { findMany: async () => [] },
      ...over,
    } as never;
  }

  it("rend 90 jours finis, un jour reçu, les autres en NaN, et la mise en ligne du 5", async () => {
    const c = await lireCalendrierGoogle(base(), maintenant);
    expect(c.jours).toHaveLength(JOURS_COURBE);
    expect(c.jours.at(-1)).toBe("2026-12-07");
    expect(c.clics.at(-1)).toBe(12);
    expect(c.clics.filter(Number.isNaN)).toHaveLength(JOURS_COURBE - 1);
    expect(c.evenements.some((e) => e.genre === "site" && e.debut === "2026-12-05")).toBe(true);
    expect(c.incomplet).toBe(false);
  });

  it("une source de repères illisible : courbe gardée, incomplet signalé", async () => {
    const c = await lireCalendrierGoogle(
      base({
        seoModification: {
          findMany: async () => {
            throw new Error("panne");
          },
        },
        generationLog: {
          findMany: async () => {
            throw new Error("panne");
          },
        },
      }),
      maintenant,
    );
    expect(c.incomplet).toBe(true);
    expect(c.clics.at(-1)).toBe(12);
  });

  it("la lecture des clics en panne remonte l'erreur (la section dit « indisponible »)", async () => {
    await expect(
      lireCalendrierGoogle(
        base({
          gscPageJour: {
            groupBy: async () => {
              throw new Error("panne");
            },
          },
        }),
        maintenant,
      ),
    ).rejects.toThrow("panne");
  });
});

describe("liste des mises à jour de Google : honnêteté de la date de relecture", () => {
  it("« relue le … » ne dépasse pas de plus de 6 mois la fin de la dernière mise à jour listée", () => {
    const derniere = MISES_A_JOUR_GOOGLE.map((m) => m.fin)
      .sort()
      .at(-1)!;
    const ecart = (Date.parse(DERNIERE_VERIFICATION) - Date.parse(derniere)) / MS;
    expect(ecart).toBeLessThanOrEqual(ECART_MAX_VERIFICATION_JOURS);
  });
  it("identifiants uniques, dates valides, début ≤ fin", () => {
    expect(new Set(MISES_A_JOUR_GOOGLE.map((m) => m.id)).size).toBe(MISES_A_JOUR_GOOGLE.length);
    for (const m of MISES_A_JOUR_GOOGLE) expect(m.debut <= m.fin).toBe(true);
  });
});

describe("G2-1 repères d'incidents Google", () => {
  it("un incident du fil devient un repère « incident » sur la fenêtre, un hors-fenêtre est écarté", async () => {
    const { evenementsIncidents } = await import("../calendrier-google");
    const r = evenementsIncidents(
      [
        { debut: "2026-03-10T08:00:00.000Z", fin: "2026-03-10T14:30:00.000Z", libelle: "test" },
        { debut: "2025-01-01T00:00:00.000Z", fin: "2025-01-02T00:00:00.000Z", libelle: "ancien" },
        { debut: "2026-03-20T00:00:00.000Z", fin: null, libelle: "ouvert" },
      ],
      "2026-03-01",
      "2026-03-31",
    );
    expect(r).toEqual([
      {
        genre: "incident",
        debut: "2026-03-10",
        fin: "2026-03-10",
        libelle: "Incident Google : test",
      },
      {
        genre: "incident",
        debut: "2026-03-20",
        fin: "2026-03-31",
        libelle: "Incident Google : ouvert",
      },
    ]);
  });
});
