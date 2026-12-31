// C9e (L5) : les variantes ajoutées au module canonique des clics rendent EXACTEMENT les requêtes
// (et donc les nombres) des anciens calculs locaux qu'elles remplacent.
import { describe, expect, it, vi } from "vitest";
import {
  lireClicsGoogleParChemin,
  lireClicsGoogleParPage,
  lireClicsGoogleParTypePage,
  lireJoursCouvertsGoogle,
  lireSommeClicsGoogle,
} from "../clics-google";

const D1 = new Date("2026-11-01T00:00:00Z");
const D2 = new Date("2026-11-28T00:00:00Z");
const SOMME = { clics: true, impressions: true, positionSum: true };

function db(lignes: unknown[] = []) {
  const groupBy = vi.fn().mockResolvedValue(lignes);
  const aggregate = vi
    .fn()
    .mockResolvedValue({ _sum: { clics: 7, impressions: 90, positionSum: 400 } });
  return { d: { gscPageJour: { groupBy, aggregate } } as never, groupBy, aggregate };
}

describe("clics Google : variantes canoniques (même requête qu'avant)", () => {
  it("fenêtre [debut, finExclue[ d'une page (suivi après publication)", async () => {
    const { d, aggregate } = db();
    const r = await lireSommeClicsGoogle(d, { debut: D1, finExclue: D2, chemin: "/fr/a" });
    expect(aggregate).toHaveBeenCalledWith({
      where: { chemin: "/fr/a", typeRecherche: "web", date: { gte: D1, lt: D2 } },
      _sum: SOMME,
    });
    expect(r).toEqual({ clics: 7, impressions: 90, positionSum: 400 });
  });

  it("par chemin, toutes les pages : aucun tri ni limite imposés (rapport, dossier, sources du site)", async () => {
    const { d, groupBy } = db([
      { chemin: "/fr/a", _sum: { clics: 2, impressions: 10, positionSum: 30 } },
    ]);
    const r = await lireClicsGoogleParChemin(d, { debut: D1, fin: D2 });
    expect(groupBy).toHaveBeenCalledWith({
      by: ["chemin"],
      where: { typeRecherche: "web", date: { gte: D1, lte: D2 } },
      _sum: SOMME,
    });
    expect(r).toEqual([{ chemin: "/fr/a", clics: 2, impressions: 10, positionSum: 30 }]);
  });

  it("par chemin avec limite : les plus affichées d'abord (opportunités, mesure d'effets)", async () => {
    const { d, groupBy } = db();
    await lireClicsGoogleParChemin(d, { debut: D1, fin: D2, limite: 500 });
    expect(groupBy).toHaveBeenCalledWith({
      by: ["chemin"],
      where: { typeRecherche: "web", date: { gte: D1, lte: D2 } },
      _sum: SOMME,
      orderBy: { _sum: { impressions: "desc" } },
      take: 500,
    });
  });

  it("par chemin, pages demandées (surveillance de l'indexation)", async () => {
    const { d, groupBy } = db();
    await lireClicsGoogleParChemin(d, { debut: D1, chemins: ["/fr/a", "/fr/b"] });
    expect(groupBy).toHaveBeenCalledWith({
      by: ["chemin"],
      where: { typeRecherche: "web", date: { gte: D1 }, chemin: { in: ["/fr/a", "/fr/b"] } },
      _sum: SOMME,
    });
  });

  it("`typeRecherche: null` ne filtre pas le type (rotation d'inspection, comportement conservé)", async () => {
    const { d, groupBy } = db();
    await lireClicsGoogleParChemin(d, { debut: D1, finExclue: D2, typeRecherche: null });
    const arg = groupBy.mock.calls[0]![0] as { where: Record<string, unknown> };
    expect(arg.where).toEqual({ date: { gte: D1, lt: D2 } });
  });

  it("jours couverts : compte les jours distincts depuis une date", async () => {
    const { d, groupBy } = db([{ date: D1 }, { date: D2 }]);
    expect(await lireJoursCouvertsGoogle(d, { debut: D1 })).toBe(2);
    expect(groupBy).toHaveBeenCalledWith({
      by: ["date"],
      where: { typeRecherche: "web", date: { gte: D1 } },
    });
  });

  it("une panne reste à l'appelant : jamais un zéro silencieux", async () => {
    const d = { gscPageJour: { groupBy: vi.fn().mockRejectedValue(new Error("x")) } } as never;
    await expect(lireClicsGoogleParChemin(d, { debut: D1 })).rejects.toThrow("x");
  });
});

describe("comparaison par type de page : même règle pour les deux périodes", () => {
  const ligne = (chemin: string, typePage: string | null, clics: number) => ({
    chemin,
    typePage,
    _sum: { clics, impressions: clics * 10, positionSum: clics },
  });

  it("un classement changé entre deux imports ne crée pas de fausse chute", async () => {
    const avant = db([ligne("/fr/formations/x", "autre", 5)]);
    const apres = db([ligne("/fr/formations/x", "offre", 5)]);
    const [a, b] = await Promise.all(
      [avant, apres].map((x) => lireClicsGoogleParTypePage(x.d, { debut: D1, fin: D2 })),
    );
    expect(a).toEqual(b);
    expect(a![0]).toMatchObject({ typePage: "offre", clics: 5 });
  });

  it("le filtre par type porte sur le type d'aujourd'hui", async () => {
    const { d } = db([ligne("/fr/formations/x", "autre", 5), ligne("/fr/blog/y", "article", 1)]);
    const r = await lireClicsGoogleParPage(d, { debut: D1, type: "offre", limite: 10 });
    expect(r.map((l) => l.chemin)).toEqual(["/fr/formations/x"]);
  });
});
