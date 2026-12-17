// DS-23 — les 7 statuts de commission regroupés en 5 onglets : aucune commission perdue ni comptée deux fois.
import { describe, expect, it } from "vitest";

import {
  ONGLETS_V10,
  STATUTS_AUTRES,
  ongletDe,
  sommeParOnglet,
  statutDemande,
} from "../argent/regroupement";

const SEPT = [
  "a_qualifier",
  "due",
  "en_attente_vigilance",
  "versee",
  "reprise",
  "annulee",
  "retenue",
] as const;

const comptes = (c: Partial<Record<(typeof SEPT)[number], number>>) =>
  ({
    a_qualifier: 0,
    due: 0,
    en_attente_vigilance: 0,
    versee: 0,
    reprise: 0,
    annulee: 0,
    retenue: 0,
    ...c,
  }) as Record<(typeof SEPT)[number], number>;

describe("regroupement des statuts en 5 onglets", () => {
  it("cinq onglets, dans l'ordre de la consigne, avec leurs libellés", () => {
    expect(ONGLETS_V10.map((o) => o.cle)).toEqual([
      "a_qualifier",
      "due",
      "en_attente_vigilance",
      "versee",
      "autres",
    ]);
    expect(ONGLETS_V10.map((o) => o.libelle)).toEqual([
      "À qualifier",
      "À verser (Dues)",
      "Suspendues (Attente vigilance)",
      "Versées",
      "Autres",
    ]);
  });

  it("chacun des 7 statuts appartient à UN onglet et un seul", () => {
    for (const s of SEPT) {
      const dans = ONGLETS_V10.filter((o) => o.statuts.includes(s));
      expect(dans, s).toHaveLength(1);
      expect(ongletDe(s)).toBe(dans[0]!.cle);
    }
    expect(ONGLETS_V10.flatMap((o) => o.statuts).sort()).toEqual([...SEPT].sort());
  });

  it("« Autres » = Reprises, Annulées, Retenues", () => {
    expect([...STATUTS_AUTRES]).toEqual(["reprise", "annulee", "retenue"]);
    expect(ongletDe("reprise")).toBe("autres");
  });

  it("somme des 5 onglets = somme des 7 statuts, pour plusieurs jeux", () => {
    const jeux = [
      comptes({}),
      comptes({
        a_qualifier: 2,
        due: 4,
        en_attente_vigilance: 1,
        versee: 9,
        reprise: 2,
        annulee: 1,
        retenue: 3,
      }),
      comptes({ retenue: 7 }),
      comptes({ versee: 100, annulee: 5 }),
    ];
    for (const c of jeux) {
      const par = sommeParOnglet(c);
      const somme5 = Object.values(par).reduce((a, b) => a + b, 0);
      const somme7 = SEPT.reduce((a, s) => a + c[s], 0);
      expect(somme5).toBe(somme7);
    }
    expect(sommeParOnglet(jeux[1]!).autres).toBe(6);
  });

  it("statutDemande : « autres » ouvre le premier statut non vide, les 7 anciens noms restent lisibles", () => {
    expect(statutDemande("autres", comptes({ annulee: 2 }))).toBe("annulee");
    expect(statutDemande("autres", comptes({}))).toBe("reprise");
    expect(statutDemande("retenue", comptes({}))).toBe("retenue");
    expect(statutDemande("due", comptes({}))).toBe("due");
    expect(statutDemande(undefined, comptes({}))).toBeUndefined();
  });
});
