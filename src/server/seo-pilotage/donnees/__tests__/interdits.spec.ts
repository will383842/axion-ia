import { describe, expect, it } from "vitest";
import { filtrerInterdits, verdictRequete } from "../interdits";

const VILLE = ["gren", "oble"].join("");

describe("verdictRequete", () => {
  it("n'exclut plus Grenoble (le siège), casse et accents indifférents", () => {
    expect(verdictRequete(`formation ia ${VILLE}`)).toEqual({ exclue: false, raisons: [] });
    expect(verdictRequete(`FORMATION IA ${VILLE.toUpperCase()}`).exclue).toBe(false);
    expect(verdictRequete("formation ia lyon").exclue).toBe(false);
  });

  it("exclut un mot interdit de publication", () => {
    const v = verdictRequete("formation ia qualiopi");
    expect(v.exclue).toBe(true);
    expect(v.raisons).toContain("qualiopi");
  });

  it("garde une requête ordinaire", () => {
    expect(verdictRequete("formation ia pour les pme")).toEqual({ exclue: false, raisons: [] });
  });

  it("requête vide : non exclue", () => {
    expect(verdictRequete("")).toEqual({ exclue: false, raisons: [] });
  });
});

describe("filtrerInterdits", () => {
  it("sépare retenues et exclues sans rien supprimer des mesures", () => {
    const entree = [
      { requete: "formation ia pme", impressions: 10 },
      { requete: `ia ${VILLE}`, impressions: 7 },
    ];
    const r = filtrerInterdits(entree);
    expect(r.retenues).toEqual(entree);
    expect(r.exclues).toEqual([]);
    const q = filtrerInterdits([{ requete: "formation ia qualiopi" }, entree[1]!]);
    expect(q.retenues).toEqual([entree[1]]);
    expect(q.exclues).toHaveLength(1);
  });
});
