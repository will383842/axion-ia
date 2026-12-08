import { describe, expect, it, vi } from "vitest";
import { lireObjectifs, partIndexee, type LecteurObjectifs } from "../objectifs";

const MAINTENANT = new Date("2027-01-25T10:00:00Z"); // fin de fenêtre : 2027-01-22

function db(sur: Partial<Record<string, unknown>> = {}): LecteurObjectifs {
  return {
    gscPageJour: {
      aggregate: vi.fn().mockImplementation(async ({ where }) => {
        // Fenêtre récente : 2 000 clics ; plus ancienne : 1 000.
        const recent = (where.date.lte as Date).getTime() >= Date.parse("2027-01-20");
        return {
          _sum: recent
            ? { clics: 2000, impressions: 40000, positionSum: 400000 }
            : { clics: 1000, impressions: 20000, positionSum: 240000 },
        };
      }),
    },
    rendezVousArrivee: {
      findFirst: vi.fn().mockResolvedValue({ createdAt: new Date("2026-06-01T00:00:00Z") }),
      count: vi.fn().mockResolvedValue(10),
    },
    geoPanelReponse: {
      count: vi.fn().mockImplementation(async ({ where }) => (where.presente ? 3 : 12)),
    },
    contentGenConfig: {
      findUnique: vi.fn().mockResolvedValue({
        value: {
          points: [
            { jour: "2027-01-20", motifs: { indexe: 80, exclu: 20, explore_non_indexe: 20 } },
            { jour: "2026-12-04", motifs: { indexe: 60, explore_non_indexe: 40 } },
          ],
          alertes: [{ motif: "explore_non_indexe", avant: 10, apres: 20 }],
        },
      }),
    },
    ...sur,
  } as unknown as LecteurObjectifs;
}

const ligne = async (d: LecteurObjectifs, cle: string) =>
  (await lireObjectifs(d, MAINTENANT)).lignes.find((l) => l.cle === cle)!;

describe("lireObjectifs", () => {
  it("clics, affichages et position viennent de la source unique des clics Google", async () => {
    const c = await ligne(db(), "clics");
    expect(c.actuelle).toBe(2000);
    expect(c.il28).toBe(1000);
    expect(c.il90).toBe(1000);
    const p = await ligne(db(), "position");
    expect(p.actuelle).toBeCloseTo(10);
  });

  it("aucune impression sur une fenêtre : indisponible, jamais 0", async () => {
    const d = db({
      gscPageJour: {
        aggregate: vi.fn().mockResolvedValue({
          _sum: { clics: null, impressions: null, positionSum: null },
        }),
      },
    });
    const c = await ligne(d, "clics");
    expect(c.actuelle).toBeNull();
    expect(c.feu).toBe("indisponible");
    expect((await ligne(d, "position")).actuelle).toBeNull();
  });

  it("une panne Google n'emporte pas les autres objectifs", async () => {
    const d = db({ gscPageJour: { aggregate: vi.fn().mockRejectedValue(new Error("x")) } });
    expect((await ligne(d, "clics")).feu).toBe("indisponible");
    expect((await ligne(d, "citations-ia")).actuelle).toBe(25);
  });

  it("indexation : part indexée parmi les pages indexables (exclusions voulues retirées)", async () => {
    expect(partIndexee({ indexe: 80, exclu: 20, explore_non_indexe: 20 })).toBe(80);
    expect(partIndexee({ exclu: 5 })).toBeNull();
    expect(partIndexee("indisponible")).toBeNull();
    const i = await ligne(db(), "indexation");
    expect(i.actuelle).toBe(80);
    expect(i.depart).toBe(60);
  });

  it("indexation : sans relevé proche de la date, indisponible", async () => {
    const d = db({
      contentGenConfig: {
        findUnique: vi.fn().mockResolvedValue({ value: { points: [], alertes: [] } }),
      },
    });
    const i = await ligne(d, "indexation");
    expect(i.actuelle).toBeNull();
    expect(i.feu).toBe("indisponible");
  });

  it("la cause probable (motif qui grossit) n'apparaît que si ça stagne ou recule", async () => {
    const i = await ligne(db(), "indexation");
    expect(i.tendance).not.toBe("recule");
    const recule = db({
      contentGenConfig: {
        findUnique: vi.fn().mockResolvedValue({
          value: {
            points: [
              { jour: "2027-01-20", motifs: { indexe: 50, explore_non_indexe: 50 } },
              { jour: "2026-12-23", motifs: { indexe: 80, explore_non_indexe: 20 } },
              { jour: "2026-12-08", motifs: { indexe: 80, explore_non_indexe: 20 } },
            ],
            alertes: [{ motif: "explore_non_indexe", avant: 20, apres: 50 }],
          },
        }),
      },
    });
    const r = await ligne(recule, "indexation");
    expect(r.tendance).toBe("recule");
    expect(r.feu).toBe("alerte");
    expect(r.cause?.texte).toContain("explore_non_indexe");
    expect(r.cause?.onglet).toBe("google");
  });

  it("citations IA : part des réponses du panel, indisponible sans réponse", async () => {
    expect((await ligne(db(), "citations-ia")).actuelle).toBe(25);
    const d = db({ geoPanelReponse: { count: vi.fn().mockResolvedValue(0) } });
    expect((await ligne(d, "citations-ia")).actuelle).toBeNull();
  });

  it("prospects : sous 3, masqué (jamais le chiffre, jamais 0)", async () => {
    const d = db({
      rendezVousArrivee: {
        findFirst: vi.fn().mockResolvedValue({ createdAt: new Date("2026-06-01T00:00:00Z") }),
        count: vi.fn().mockResolvedValue(2),
      },
    });
    const p = await ligne(d, "prospects");
    expect(p.actuelle).toBeNull();
    expect(p.masquee).toBe(true);
    expect(p.feu).toBe("indisponible");
  });

  it("prospects : relevé commencé après la fenêtre = indisponible, pas un faux zéro", async () => {
    const d = db({
      rendezVousArrivee: {
        findFirst: vi.fn().mockResolvedValue({ createdAt: new Date("2027-01-10T00:00:00Z") }),
        count: vi.fn().mockResolvedValue(0),
      },
    });
    const p = await ligne(d, "prospects");
    expect(p.actuelle).toBeNull();
    expect(p.masquee).toBe(false);
  });

  it("prospects : 10 rendez-vous lus par fenêtre", async () => {
    expect((await ligne(db(), "prospects")).actuelle).toBe(10);
  });

  // --- Réserves de la relecture (PR #3338) ---

  it("réserve 1 : le feu et la courbe parlent du même jour (fin de fenêtre, départ mesuré à sa fin)", async () => {
    const c = await ligne(db(), "clics");
    // Départ 1000 mesuré fenêtre finissant le 2026-12-05 ; cible 1300 au 2027-03-08 ; lecture au 2027-01-22.
    expect(c.depart).toBe(1000);
    const jours = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 86_400_000;
    const attendu =
      1000 + (300 * jours("2026-12-05", "2027-01-22")) / jours("2026-12-05", "2027-03-08");
    expect(c.attendu).toBeCloseTo(attendu, 5);
    expect(c.courbe.trajectoire.at(-1)).toBeCloseTo(c.attendu as number, 5);
  });

  it("réserve 2 : relevé prospects récent = départ lu à la première fenêtre complète, cible lisible", async () => {
    const d = db({
      rendezVousArrivee: {
        findFirst: vi.fn().mockResolvedValue({ createdAt: new Date("2026-12-20T08:00:00Z") }),
        count: vi.fn().mockResolvedValue(10),
      },
    });
    const p = await ligne(d, "prospects");
    expect(p.depart).toBe(10);
    expect(p.cible).toBeCloseTo(13, 5);
    expect(p.feu).not.toBe("indisponible");
  });

  it("réserve 2 : relevé qui n'a pas encore une fenêtre complète = départ indisponible, pas de faux zéro", async () => {
    const d = db({
      rendezVousArrivee: {
        findFirst: vi.fn().mockResolvedValue({ createdAt: new Date("2027-01-10T08:00:00Z") }),
        count: vi.fn().mockResolvedValue(10),
      },
    });
    const p = await ligne(d, "prospects");
    expect(p.depart).toBeNull();
    expect(p.cible).toBeNull();
  });

  const rdvParFenetre = (recent: number, ancien: number) => ({
    findFirst: vi.fn().mockResolvedValue({ createdAt: new Date("2026-06-01T00:00:00Z") }),
    count: vi
      .fn()
      .mockImplementation(async ({ where }) =>
        (where.createdAt.lt as Date).getTime() > Date.parse("2027-01-20") ? recent : ancien,
      ),
  });

  it("réserve 3 : de 12 à moins de 3, rouge « recule » sans jamais montrer le chiffre", async () => {
    const p = await ligne(db({ rendezVousArrivee: rdvParFenetre(1, 12) }), "prospects");
    expect(p.actuelle).toBeNull();
    expect(p.masquee).toBe(true);
    expect(p.feu).toBe("alerte");
    expect(p.tendance).toBe("recule");
    expect(p.phrase).toContain("moins de 3");
    expect(p.phrase).toContain("12");
    expect(p.cause).not.toBeNull();
  });

  it("réserve 4 : un drapeau par valeur (28 jours masqué, actuel lisible)", async () => {
    const p = await ligne(db({ rendezVousArrivee: rdvParFenetre(12, 1) }), "prospects");
    expect(p.actuelle).toBe(12);
    expect(p.masquee).toBe(false);
    expect(p.il28).toBeNull();
    expect(p.masqueIl28).toBe(true);
    expect(p.tendance).toBe("progresse");
    expect(p.phrase).toContain("moins de 3");
  });

  it("réserve 5 : l'explication de l'indexation parle des pages inspectées", async () => {
    const i = await ligne(db(), "indexation");
    expect(i.explication).toMatch(/inspectées/);
  });
});
