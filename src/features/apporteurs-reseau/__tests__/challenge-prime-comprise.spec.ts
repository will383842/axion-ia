/**
 * Prime du mois comprise dans les niveaux d'un challenge de démarrage : la lecture du règlement, le
 * calcul des niveaux de la personne et la garde d'ajout. Montants et dates INVENTÉS.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { gardePrimeComprise, MESSAGE_PRIME_COMPRISE_MANQUANTE } from "../challenge-avenant";
import {
  niveauxDeLaPersonne,
  palierAtteint,
  rangsVisesPar,
  type Palier,
} from "../challenge-paliers";
import { primeComprisePertinente, type PrimeComprise } from "../challenge-prime-comprise";
import { bornesDuMois, lirePrimeComprise } from "../challenge-regles";

const p = (marche: number, seuil: number, euros: number): Palier => ({
  marche,
  seuil,
  montantHtCents: euros * 100,
});
const DEMARRAGE = [
  p(1, 1, 110),
  p(2, 2, 220),
  p(3, 3, 330),
  p(4, 4, 440),
  p(5, 8, 900),
  p(6, 12, 1_700),
];
const MARS = [p(1, 3, 130), p(2, 5, 470), p(3, 12, 1_700)];

const PHRASE_1 =
  "Les montants des niveaux à 8 et à 12 journées comprennent la prime du challenge de mars 2031.";
const PHRASE_2 =
  "Tant qu'une de vos journées facturées en mars 2031 attend son paiement, et jusqu'au 15 mai 2031 au plus tard, ces niveaux ne sont pas versés.";
const REGLEMENT = `Règlement inventé.\n\n${PHRASE_1} ${PHRASE_2}`;

const lue = (o: Partial<Extract<PrimeComprise, { etat: "lue" }>>): PrimeComprise => ({
  etat: "lue",
  rangsVises: [5, 6],
  mois: "mars 2031",
  primeHtCents: 0,
  attente: false,
  ventesEnAttente: 0,
  finAttenteLe: null,
  jusquAu: "2031-05-15",
  ...o,
});

describe("lirePrimeComprise", () => {
  it("rend les seuils visés, le mois et la date", () => {
    expect(lirePrimeComprise(REGLEMENT)).toEqual({
      seuilsVises: [8, 12],
      mois: "mars 2031",
      jusquAu: "2031-05-15",
    });
  });
  it("lit à plat : apostrophe courbe, espaces, majuscules, « 1er »", () => {
    const r = REGLEMENT.replace(/'/g, "’")
      .replace(/ /g, "  ")
      .replace("LES", "les")
      .toUpperCase()
      .replace("15  MAI", "1ER  JUIN");
    expect(lirePrimeComprise(r)).toMatchObject({ jusquAu: "2031-06-01" });
  });
  it("aucune des deux phrases : aucune", () => {
    expect(lirePrimeComprise("Règlement sans rien.")).toEqual({ etat: "aucune" });
  });
  it.each([
    ["seule la première", PHRASE_1],
    ["seule la seconde", PHRASE_2],
    ["la première deux fois", `${PHRASE_1} ${PHRASE_1} ${PHRASE_2}`],
    ["la seconde deux fois", `${PHRASE_1} ${PHRASE_2} ${PHRASE_2}`],
    ["deux mois différents", `${PHRASE_1} ${PHRASE_2.replace("en mars 2031", "en avril 2031")}`],
    ["mois inconnu", `${PHRASE_1} ${PHRASE_2}`.replace(/mars 2031/g, "marsse 2031")],
    ["date impossible", `${PHRASE_1} ${PHRASE_2.replace("15 mai", "31 avril")}`],
    ["même seuil deux fois", `${PHRASE_1.replace("à 12", "à 8")} ${PHRASE_2}`],
  ])("%s : douteuse", (_n, r) => {
    expect(lirePrimeComprise(r)).toEqual({ etat: "douteuse" });
  });
  it("les bornes du mois", () => {
    expect(bornesDuMois("février 2032")).toEqual({ debutLe: "2032-02-01", finLe: "2032-02-29" });
    expect(bornesDuMois("marsse 2032")).toBeNull();
  });
});

describe("rangsVisesPar", () => {
  it("les niveaux à partir du premier seuil visé", () => {
    expect(rangsVisesPar([8, 12], DEMARRAGE)).toEqual([5, 6]);
  });
  it("un seuil visé qui n'est pas un niveau, ou un niveau plus haut non visé : rien", () => {
    expect(rangsVisesPar([8, 11], DEMARRAGE)).toBeNull();
    expect(rangsVisesPar([4, 12], DEMARRAGE)).toBeNull();
    expect(rangsVisesPar([8, 12], [...DEMARRAGE, p(7, 20, 2_500)])).toBeNull();
  });
});

/** Écrit à part du code : les montants, sans les fonctions du module. */
const quatrePremiers = (n: number) => (n >= 4 ? 440 : n === 3 ? 330 : n === 2 ? 220 : n ? 110 : 0);
const mars = (n: number) => (n >= 12 ? 1_700 : n >= 5 ? 470 : n >= 3 ? 130 : 0);
const publie = (n: number) => (n >= 12 ? 1_700 : n >= 8 ? 900 : quatrePremiers(n));

describe("niveauxDeLaPersonne", () => {
  it("toutes les répartitions de 0 à 14 ventes en mars et 0 à 14 après", () => {
    for (let m = 0; m <= 14; m++)
      for (let a = 0; a <= 14; a++) {
        const j = mars(m) * 100;
        const { pourVerser, pourGarder } = niveauxDeLaPersonne(
          DEMARRAGE,
          lue({ primeHtCents: j }),
          null,
        );
        expect(pourVerser).toEqual(pourGarder);
        const total = (palierAtteint(pourVerser, m + a)?.montantHtCents ?? 0) + j;
        const plancher = (quatrePremiers(m + a) + mars(m)) * 100;
        expect(total, `${m}+${a}`).toBeGreaterThanOrEqual(plancher);
        expect(total, `${m}+${a}`).toBe(Math.max(plancher, publie(m + a) * 100));
      }
  });

  it.each([
    [0, 8, 0, [1, 2, 3, 4, 5, 6], 900, 900],
    [0, 12, 0, [1, 2, 3, 4, 5, 6], 1_700, 1_700],
    [2, 10, 0, [1, 2, 3, 4, 5, 6], 1_700, 1_700],
    [3, 5, 130, [1, 2, 3, 4, 5, 6], 770, 900],
    [3, 9, 130, [1, 2, 3, 4, 5, 6], 1_570, 1_700],
    [4, 8, 130, [1, 2, 3, 4, 5, 6], 1_570, 1_700],
    [5, 0, 470, [1, 2, 3, 4, 6], 440, 910],
    [5, 3, 470, [1, 2, 3, 4, 6], 440, 910],
    [5, 7, 470, [1, 2, 3, 4, 6], 1_230, 1_700],
    [12, 0, 1_700, [1, 2, 3, 4], 440, 2_140],
    [12, 4, 1_700, [1, 2, 3, 4], 440, 2_140],
  ])("%i en mars, %i après", (m, a, j, rangs, dem, total) => {
    const { pourGarder } = niveauxDeLaPersonne(DEMARRAGE, lue({ primeHtCents: j * 100 }), null);
    expect(pourGarder.map((x) => x.marche)).toEqual(rangs);
    const du = palierAtteint(pourGarder, m + a)?.montantHtCents ?? 0;
    expect(du).toBe(dem * 100);
    expect(du + j * 100).toBe(total * 100);
    expect((palierAtteint(MARS, m)?.montantHtCents ?? 0) / 100).toBe(j);
  });

  it("sans objet : les niveaux publiés, deux fois", () => {
    expect(niveauxDeLaPersonne(DEMARRAGE, { etat: "sans_objet" }, null)).toEqual({
      pourVerser: DEMARRAGE,
      pourGarder: DEMARRAGE,
    });
  });
  it("en attente : on verse sans les niveaux visés, on garde la liste", () => {
    const r = niveauxDeLaPersonne(
      DEMARRAGE,
      lue({ primeHtCents: 13_000, attente: true, ventesEnAttente: 1 }),
      null,
    );
    expect(r.pourVerser.map((x) => x.marche)).toEqual([1, 2, 3, 4]);
    expect(r.pourGarder.map((x) => x.marche)).toEqual([1, 2, 3, 4, 5, 6]);
  });
  it("illisible : verse les niveaux de la version 1, garde les publiés", () => {
    const v1 = DEMARRAGE.slice(0, 4);
    expect(niveauxDeLaPersonne(DEMARRAGE, { etat: "illisible" }, v1)).toEqual({
      pourVerser: v1,
      pourGarder: DEMARRAGE,
    });
    expect(niveauxDeLaPersonne(DEMARRAGE, { etat: "illisible" }, null).pourVerser).toEqual([]);
  });
});

describe("primeComprisePertinente", () => {
  const c = { niveau: "demarrage", reglement: REGLEMENT };
  it("seulement à partir du premier seuil visé, ou avec un versement à un rang visé", () => {
    expect(primeComprisePertinente(c, DEMARRAGE, 7, [])).toBe(false);
    expect(primeComprisePertinente(c, DEMARRAGE, 8, [])).toBe(true);
    expect(primeComprisePertinente(c, DEMARRAGE, 7, [6])).toBe(true);
    expect(primeComprisePertinente(c, DEMARRAGE, 7, [4])).toBe(false);
  });
  it("jamais hors démarrage ni sans les phrases ; toujours quand la phrase est douteuse", () => {
    expect(primeComprisePertinente({ ...c, niveau: "mensuel" }, DEMARRAGE, 20, [])).toBe(false);
    expect(primeComprisePertinente({ ...c, reglement: "Rien." }, DEMARRAGE, 20, [])).toBe(false);
    expect(primeComprisePertinente({ ...c, reglement: PHRASE_1 }, DEMARRAGE, 0, [])).toBe(true);
  });
});

describe("garde d'ajout de niveaux", () => {
  const v1 = DEMARRAGE.slice(0, 4);
  const base = {
    niveau: "demarrage",
    avant: { reglement: "Règlement inventé.", paliers: v1 },
    apres: { reglement: "Règlement inventé.\n\nComplément.", paliers: DEMARRAGE },
    moisRecouvrant: true,
  };
  it("refuse d'ajouter un niveau sans les phrases quand un mensuel recouvre", () => {
    expect(gardePrimeComprise(base)).toBe(MESSAGE_PRIME_COMPRISE_MANQUANTE);
  });
  it("accepte avec les deux phrases", () => {
    expect(
      gardePrimeComprise({ ...base, apres: { reglement: REGLEMENT, paliers: DEMARRAGE } }),
    ).toBeNull();
  });
  it("refuse quand un seuil visé n'est pas un niveau", () => {
    const apres = { reglement: REGLEMENT, paliers: DEMARRAGE.slice(0, 5) };
    expect(gardePrimeComprise({ ...base, apres })).toBe(MESSAGE_PRIME_COMPRISE_MANQUANTE);
  });
  it("sans mensuel qui recouvre, ou hors démarrage, ou sans niveau ajouté : rien", () => {
    expect(gardePrimeComprise({ ...base, moisRecouvrant: false })).toBeNull();
    expect(gardePrimeComprise({ ...base, niveau: "annuel" })).toBeNull();
    expect(gardePrimeComprise({ ...base, apres: { ...base.apres, paliers: v1 } })).toBeNull();
  });
  it("refuse un complément qui change une réponse déjà lue", () => {
    const avant = { reglement: REGLEMENT, paliers: DEMARRAGE };
    for (const reglement of [
      `${REGLEMENT}\n\n${PHRASE_2.replace("15 mai", "30 mai")}`,
      `${REGLEMENT}\n\n${PHRASE_1}`,
    ])
      expect(
        gardePrimeComprise({
          ...base,
          avant,
          apres: { reglement, paliers: DEMARRAGE },
          moisRecouvrant: false,
        }),
      ).toBe(MESSAGE_PRIME_COMPRISE_MANQUANTE);
    expect(
      gardePrimeComprise({
        ...base,
        avant,
        apres: { reglement: `${REGLEMENT}\n\nAutre paragraphe.`, paliers: DEMARRAGE },
      }),
    ).toBeNull();
  });
});
