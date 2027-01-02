/**
 * Challenges réservés à ceux qui ont fini « Premiers pas » (lot 6b) — règles PURES. Dates INVENTÉES.
 */
import { describe, expect, it } from "vitest";

import { naitAuFranchissement } from "../challenge-carte-annee";
import { genererReglement, type Marche } from "../challenge-reglement-genere";
import {
  aDesFenetresIndividuelles,
  empreinteChallenge,
  fenetreIndividuelle,
  type Fenetre,
  type ReglesFenetre,
} from "../challenge-regles";
import { refusDuReserve } from "../challenge-regles-propres";

const DEMARRAGE: ReglesFenetre = {
  debutLe: "2031-03-01",
  finLe: "2032-04-30",
  paiementJusquAu: "2032-06-30",
  dureeIndividuelleJours: 100,
  departAuPlusTotLe: "2031-03-01",
  entrantsJusquAu: "2031-12-31",
  reserveApresId: null,
  reserveApres: null,
};

const reserve = (debutLe: string, finLe: string, paiementJusquAu: string): ReglesFenetre => ({
  debutLe,
  finLe,
  paiementJusquAu,
  reserveApresId: "d",
  reserveApres: DEMARRAGE,
});

const A = reserve("2031-06-01", "2031-06-30", "2031-08-14");
const B = reserve("2031-07-01", "2031-08-31", "2031-10-15");

const jours = (de: string, a: string): string[] => {
  const out: string[] = [];
  for (let d = Date.parse(de); d <= Date.parse(a); d += 86_400_000)
    out.push(new Date(d).toISOString().slice(0, 10));
  return out;
};
const dans = (f: Fenetre | null, j: string) => !!f && f.debutLe <= j && j <= f.finLe;

describe("la période d'une personne sur un challenge réservé", () => {
  it("une vente va dans un seul challenge, aucun jour perdu (toutes les dates)", () => {
    const factures = jours("2031-03-01", "2032-04-30");
    const fautes: string[] = [];
    for (const signe of jours("2030-11-01", "2031-12-31")) {
      const pp = fenetreIndividuelle(DEMARRAGE, signe)!;
      const a = fenetreIndividuelle(A, signe);
      const b = fenetreIndividuelle(B, signe);
      // Jusqu'à la fin du dernier réservé, ou la fin de SES jours s'ils vont au-delà.
      const dernier = pp.finLe > B.finLe ? pp.finLe : B.finLe;
      for (const j of factures) {
        const n = Number(dans(pp, j)) + Number(dans(a, j)) + Number(dans(b, j));
        // A et B sont de deux types : un même jour n'est jamais dans les deux (juin, puis juillet-août).
        const attendu = j >= pp.debutLe && j <= dernier ? 1 : 0;
        if (n !== attendu) fautes.push(`${signe} ${j} ${n}`);
      }
    }
    expect(fautes.slice(0, 5)).toEqual([]);
  });

  it.each([
    ["2030-11-15", "2031-06-09", "2031-06-10", "A"],
    ["2031-03-01", "2031-06-09", "2031-06-10", "A"],
    ["2031-03-12", "2031-06-20", "2031-06-21", "A"],
    ["2031-04-20", "2031-07-29", "2031-07-30", "B"],
    ["2031-09-30", "2032-01-08", null, null],
  ])("signé le %s : fin le %s, entrée le %s", (signe, fin, entree, lequel) => {
    expect(fenetreIndividuelle(DEMARRAGE, signe)!.finLe).toBe(fin);
    const a = fenetreIndividuelle(A, signe);
    const b = fenetreIndividuelle(B, signe);
    if (lequel === "A")
      expect(a).toEqual({ debutLe: entree, finLe: A.finLe, paiementJusquAu: A.paiementJusquAu });
    else expect(a).toBeNull();
    // Qui est entré avant juillet a tout B.
    if (lequel === "A") expect(b!.debutLe).toBe(B.debutLe);
    if (lequel === "B") expect(b!.debutLe).toBe(entree);
    if (lequel === null) expect(b).toBeNull();
  });

  it("dans le doute, fermé", () => {
    expect(fenetreIndividuelle(A, null)).toBeNull();
    expect(fenetreIndividuelle({ ...A, reserveApres: null }, "2030-11-15")).toBeNull();
    const trop = {
      ...A,
      reserveApres: { ...DEMARRAGE, entrantsJusquAu: "2031-02-28" },
    };
    expect(fenetreIndividuelle(trop, "2031-03-01")).toBeNull();
    const sansDuree = { ...A, reserveApres: { ...DEMARRAGE, dureeIndividuelleJours: null } };
    expect(fenetreIndividuelle(sansDuree, "2030-11-15")).toBeNull();
    expect(aDesFenetresIndividuelles(A)).toBe(true);
    expect(aDesFenetresIndividuelles({ ...A, reserveApresId: null, reserveApres: null })).toBe(
      false,
    );
  });

  it("la prime naît au paiement pour tout challenge réservé, mensuel compris", () => {
    const c = {
      niveau: "mensuel",
      reglement: "",
      debutLe: new Date("2031-06-01"),
      finLe: new Date("2031-06-30"),
    };
    expect(naitAuFranchissement({ ...c, reserveApresId: "d" })).toBe(true);
    expect(naitAuFranchissement({ ...c, reserveApresId: null })).toBe(false);
  });
});

const REGLE = {
  titre: "Essai",
  debutLe: "2031-06-01",
  finLe: "2031-06-30",
  paiementJusquAu: "2031-08-14",
  produit: "journee-ia" as const,
  critere: "facturees_dans_la_periode" as const,
  seuil: 1,
  primeHtCents: 7_000,
  reglement: "Texte.",
};

describe("colonne vide : rien ne change", () => {
  it("l'empreinte ne bouge que si la case est remplie", () => {
    const avant = empreinteChallenge(REGLE);
    expect(empreinteChallenge({ ...REGLE, reserveApresId: null })).toBe(avant);
    expect(empreinteChallenge({ ...REGLE, reserveApresId: "d" })).not.toBe(avant);
  });

  const marches: Marche[] = [
    [1, 70],
    [3, 290],
    [5, 610],
  ].map(([seuil, euros]) => ({
    seuil: seuil!,
    montantHtCents: euros! * 100,
    typeRecompense: "argent",
    libelleRecompense: null,
  }));
  const definition = {
    debutLe: "2031-06-01",
    finLe: "2031-06-30",
    paiementJusquAu: "2031-08-14",
    marches,
    prixNetMinimumCents: null,
    carenceJours: null,
  };
  const ordinaire = genererReglement(definition);
  const reservee = genererReglement({
    ...definition,
    reserve: { dureeJours: 100, departLe: "2031-03-01" },
  });

  it("le règlement d'un réservé : les cinq remplacements, et rien d'autre", () => {
    const attendu = ordinaire
      .replace(
        "tous les apporteurs sous contrat.",
        "tous les apporteurs sous contrat dont les 100 jours de Premiers pas sont terminés. Vous participez dès le lendemain de votre dernier jour, jusqu’à la fin du challenge. Ces 100 jours partent du jour où Axion-IA.com signe à son tour votre contrat, ou du 1er mars 2031 si votre contrat est plus ancien.",
      )
      .replace(
        "Cette prime s’ajoute à vos commissions et aux primes des autres challenges publiés, si vous en remplissez les conditions.",
        "Cette prime s’ajoute à vos commissions.",
      )
      .replace(
        "Une même Journée peut compter dans plusieurs challenges, mais une seule fois dans chacun.",
        "Une Journée facturée pendant vos 100 jours compte pour Premiers pas, pas pour ce challenge.",
      )
      .replace("La date qui compte est", "La date qui compte pour la période est")
      .replace(
        /Quand : [^\n]*/,
        /Quand : [^\n]*/.exec(genererReglement({ ...definition, finLe: "2031-08-31" }))![0],
      );
    // Le paragraphe long : « chaque niveau a sa propre date », mot pour mot celui des longues périodes.
    expect(reservee).toContain("Chaque niveau a sa propre date");
    expect(reservee).toBe(attendu);
  });

  const c = { niveau: "mensuel", reglement: reservee, reserveApresId: "d" };

  it("publication : accepté quand tout concorde", () => {
    expect(refusDuReserve(c, DEMARRAGE)).toBeNull();
    expect(refusDuReserve({ ...c, niveau: "temps_fort" }, DEMARRAGE)).toBeNull();
    expect(
      refusDuReserve({ niveau: "mensuel", reglement: ordinaire, reserveApresId: null }, null),
    ).toBeNull();
  });

  it.each([
    ["sans la phrase", { ...c, reglement: ordinaire }, DEMARRAGE, "reserve_phrase_manquante"],
    ["phrase sans la case", { ...c, reserveApresId: null }, null, "reserve_phrase_sans_case"],
    ["référence absente", c, null, "reserve_reference_absente"],
    [
      "autre durée",
      c,
      { ...DEMARRAGE, dureeIndividuelleJours: 90 },
      "reserve_reference_differente",
    ],
    [
      "autre date",
      c,
      { ...DEMARRAGE, departAuPlusTotLe: "2031-03-02" },
      "reserve_reference_differente",
    ],
    [
      "cumul avec les autres challenges",
      { ...c, reglement: `${reservee}\n\nElle s’ajoute aux primes des autres challenges publiés.` },
      DEMARRAGE,
      "reserve_cumul",
    ],
    [
      "une Journée dans plusieurs challenges",
      { ...c, reglement: `${reservee}\n\nUne Journée peut compter dans plusieurs challenges.` },
      DEMARRAGE,
      "reserve_cumul",
    ],
    ["type annuel", { ...c, niveau: "annuel" }, DEMARRAGE, "reserve_type"],
    ["type démarrage", { ...c, niveau: "demarrage" }, DEMARRAGE, "reserve_type"],
  ] as const)("publication refusée : %s", (_nom, ligne, ref, code) => {
    expect(refusDuReserve(ligne, ref)).toBe(code);
  });
});
