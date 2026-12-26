// Règlement généré pour plusieurs niveaux. Montants, seuils et dates inventés.
import { describe, expect, it } from "vitest";

import {
  genererReglement,
  marchesAbsentesDuReglement,
  validerDefinition,
  validerReglementPaliers,
  type MarcheBrute,
  type TextesSaisis,
} from "../challenge-reglement-genere";
import {
  lireConditionDePrix,
  prixCiteSansEtreLu,
  reglementAttendLeRapport,
  reglementExclutLAutoAchat,
} from "../challenge-regles";

const MARCHES = [
  { seuil: 3, montantHtCents: 11100, typeRecompense: "argent", libelleRecompense: null },
  { seuil: 7, montantHtCents: 44400, typeRecompense: "coffret", libelleRecompense: "Un coffret" },
  { seuil: 12, montantHtCents: 1234500, typeRecompense: "argent", libelleRecompense: null },
] as const;

const DEF = {
  debutLe: "2031-05-01",
  finLe: "2031-05-31",
  paiementJusquAu: "2031-07-15",
  marches: MARCHES,
  prixNetMinimumCents: 77700,
  carenceJours: 30,
  plafondAnnuelCents: null,
};

const textes = (p: Partial<TextesSaisis> = {}): TextesSaisis => ({
  titre: "Mai 2031",
  niveau: "mensuel",
  debutLe: "2031-05-01",
  finLe: "2031-05-31",
  paiementJusquAu: "",
  theme: "",
  saison: "",
  couleurFamille: "",
  accrocheEmail: "",
  reglement: "",
  ...p,
});
const marche = (seuil: string, montant: string): MarcheBrute => ({
  seuil,
  montant,
  type: "argent",
  libelle: "",
});

describe("règlement généré", () => {
  const texte = genererReglement(DEF);

  it("écrit chaque niveau et dit que le montant est un total", () => {
    expect(texte).toContain("À partir de 3 Journées IA : 111 € HT en tout.");
    expect(texte).toContain("À partir de 12 Journées IA : 12 345 € HT en tout.");
    expect(texte).toContain("un TOTAL, pas une somme");
    expect(marchesAbsentesDuReglement(texte, MARCHES)).toEqual([]);
  });

  it("passe le filtre des formules de pression", () => {
    expect(validerReglementPaliers("Mai 2031", texte, MARCHES)).toEqual([]);
  });

  it("porte les clauses que le calcul reconnaît, et seulement si elles sont réglées", () => {
    expect(lireConditionDePrix(texte)).toEqual({ etat: "minimum", cents: 77700 });
    expect(reglementAttendLeRapport(texte)).toBe(true);
    expect(reglementExclutLAutoAchat(texte)).toBe(true);
    const sans = genererReglement({ ...DEF, prixNetMinimumCents: null, carenceJours: null });
    expect(lireConditionDePrix(sans)).toEqual({ etat: "aucune" });
    expect(reglementAttendLeRapport(sans)).toBe(false);
  });

  // Constat : la publication (lot 5-B2) ne connaît que le montant du premier niveau et refuse les
  // autres montants écrits. Ce test tombera quand elle connaîtra tous les niveaux.
  it("les montants des autres niveaux ne sont pas encore reconnus à la publication", () => {
    expect(prixCiteSansEtreLu(texte, [MARCHES[0].montantHtCents])).toBe(true);
    expect(
      prixCiteSansEtreLu(
        texte,
        MARCHES.map((m) => m.montantHtCents),
      ),
    ).toBe(false);
  });

  it("ne dit plus « sans inscription » quand une acceptation est demandée", () => {
    expect(genererReglement({ ...DEF, acceptationExigee: true })).not.toContain("sans inscription");
  });

  it("un règlement retouché qui perd un niveau est refusé", () => {
    const retouche = texte.replace("111 € HT", "99 € HT");
    expect(validerReglementPaliers("Mai 2031", retouche, MARCHES).join(" ")).toContain(
      "ne porte pas le niveau",
    );
  });
});

describe("saisie des niveaux", () => {
  it.each([1, 4, 5])("accepte %s niveaux", (n) => {
    const marches = Array.from({ length: n }, (_, i) =>
      marche(String(i + 1), String((i + 1) * 10)),
    );
    expect(validerDefinition(textes(), marches, 10).ok).toBe(true);
  });

  it.each([
    ["seuils non croissants", [marche("5", "10"), marche("5", "20")], 10],
    ["montants non croissants", [marche("1", "20"), marche("2", "20")], 10],
    ["plus de niveaux que permis", [marche("1", "1"), marche("2", "2")], 1],
    ["aucun niveau", [], 10],
    ["montant nul", [marche("1", "0")], 10],
  ] as const)("refuse : %s", (_nom, marches, max) => {
    expect(validerDefinition(textes(), marches, max).ok).toBe(false);
  });

  it("refuse un titre ou un texte de pression", () => {
    expect(
      validerReglementPaliers("Vite", `${genererReglement(DEF)}\nDerniers jours`, MARCHES),
    ).not.toEqual([]);
  });
});

describe("cumul des primes, dit comme dans les règlements", () => {
  it("cumul entre challenges et une Journée une seule fois dans chacun, avec ou sans acceptation", () => {
    for (const acceptationExigee of [false, true]) {
      const t = genererReglement({ ...DEF, acceptationExigee }).replace(/’/g, "'");
      expect(t).toContain(
        "Cette prime s'ajoute à vos commissions et aux primes des autres challenges publiés, si vous en remplissez les conditions.",
      );
      expect(t).toContain(
        "Une même Journée peut compter dans plusieurs challenges, mais une seule fois dans chacun.",
      );
      expect(t).not.toMatch(/ne se cumule|vendue/);
      // Entre challenges on ajoute ; entre les niveaux d'un même challenge, jamais.
      expect(t).toMatch(/niveaux[^.]*ne s'additionnent (pas|jamais)/);
    }
  });
});
