/** Le total des parts (engagées + nouvelles) ne dépasse jamais le prix de la session. En centimes. */
import { describe, expect, it } from "vitest";

import { plafonnerParts, type LignePayeur, type TypePayeur } from "./dossier-payeurs";

const part = (payeurType: TypePayeur, payeurNom: string, montantAttenduCents: number) =>
  ({ payeurType, payeurNom, montantAttenduCents }) satisfies LignePayeur;
const opco = (n: number, nom = "Atlas") => part("opco_subroge", nom, n);
const ent = (n: number, nom = "Acme") => part("entreprise", nom, n);

describe("session intra à 1 000,00 €", () => {
  const PRIX = 100_000;

  it.each<[string, LignePayeur[], LignePayeur[], LignePayeur[]]>([
    ["rien d'engagé", [opco(60_000), ent(40_000)], [], [opco(60_000), ent(40_000)]],
    ["OPCO 1 000 € engagé, accord à 600 €", [opco(60_000), ent(40_000)], [opco(100_000)], []],
    ["OPCO 1 000 € engagé, refus", [ent(100_000)], [opco(100_000)], []],
    ["OPCO 655,50 € engagé, refus", [ent(100_000)], [opco(65_550)], [ent(34_450)]],
    [
      "OPCO 600 € engagé, accord à 600 €",
      [opco(60_000), ent(40_000)],
      [opco(60_000)],
      [ent(40_000)],
    ],
    ["entreprise 400 € engagée, refus", [ent(100_000)], [ent(40_000)], [ent(60_000)]],
    [
      "entreprise 400 € engagée, accord à 800 €",
      [opco(80_000), ent(20_000)],
      [ent(40_000)],
      [opco(60_000)],
    ],
    [
      "entreprise engagée sous un ancien nom",
      [opco(60_000), ent(40_000)],
      [ent(40_000, "Ex")],
      [opco(60_000)],
    ],
    [
      "deux dossiers, tout est engagé",
      [opco(60_000), ent(40_000)],
      [opco(60_000), ent(40_000)],
      [],
    ],
    ["engagé plus que le prix", [ent(100_000)], [opco(100_000), ent(1)], []],
    [
      "plusieurs inscrits au prix entier",
      [ent(140_000), opco(60_000)],
      [],
      [ent(40_000), opco(60_000)],
    ],
    ["un centime reste", [ent(100_000)], [opco(99_999)], [ent(1)]],
  ])("%s", (_nom, lignes, engagees, attendu) => {
    const nouvelles = plafonnerParts(lignes, engagees, PRIX);
    expect(nouvelles).toEqual(attendu);
    const total = (l: LignePayeur[]) => l.reduce((n, x) => n + x.montantAttenduCents, 0);
    expect(total(nouvelles)).toBe(Math.max(0, PRIX - total(engagees)));
  });
});

describe("session inter : le prix est la somme des places", () => {
  it("une part engagée se retire du même payeur, pas de son voisin", () => {
    expect(plafonnerParts([ent(50_000, "A"), ent(50_000, "B")], [ent(50_000, "A")], null)).toEqual([
      ent(50_000, "B"),
    ]);
    expect(
      plafonnerParts([opco(50_000, "Atlas"), opco(50_000, "Akto")], [opco(50_000, "Atlas")], null),
    ).toEqual([opco(50_000, "Akto")]);
  });

  it("le trop engagé de A réduit d'abord le financeur, pas l'entreprise B", () => {
    expect(
      plafonnerParts([opco(30_000), ent(20_000, "A"), ent(50_000, "B")], [ent(50_000, "A")], null),
    ).toEqual([ent(50_000, "B")]);
  });
});
