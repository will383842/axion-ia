import { describe, expect, it } from "vitest";

import {
  CLE_REGISTRE_INDISPONIBLE,
  CLE_REGISTRE_RAISON,
  kbisExige,
  libelleRaisonRegistre,
  piecesDeposables,
} from "../signature-regles";

// Chantier « e-mails Kbis » (PR 2) : le Kbis se dépose quand le registre est resté muet.

describe("kbisExige : lu dans le JSON `declarations`", () => {
  it("exigé seulement quand le marqueur « registre muet » est posé", () => {
    expect(kbisExige({})).toBe(false);
    expect(kbisExige(null)).toBe(false);
    expect(kbisExige(undefined)).toBe(false);
    expect(kbisExige({ dec_1: "2026-10-01" })).toBe(false);
    expect(kbisExige({ [CLE_REGISTRE_INDISPONIBLE]: "2026-12-01T10:00:00.000Z" })).toBe(true);
  });

  it("la raison seule n'exige rien", () => {
    expect(kbisExige({ [CLE_REGISTRE_RAISON]: "introuvable" })).toBe(false);
  });
});

describe("piecesDeposables(etat, { kbisExige })", () => {
  it("modifiable : les pièces du dossier, plus le Kbis quand il est exigé", () => {
    expect(piecesDeposables("modifiable")).toEqual(["identite", "rib", "rc_pro"]);
    expect(piecesDeposables("modifiable", { kbisExige: false })).toEqual([
      "identite",
      "rib",
      "rc_pro",
    ]);
    expect(piecesDeposables("modifiable", { kbisExige: true })).toEqual([
      "identite",
      "rib",
      "rc_pro",
      "immatriculation",
    ]);
  });

  it("a_verifier : rien sans marqueur, le Kbis seul avec", () => {
    expect(piecesDeposables("a_verifier")).toEqual([]);
    expect(piecesDeposables("a_verifier", { kbisExige: false })).toEqual([]);
    expect(piecesDeposables("a_verifier", { kbisExige: true })).toEqual(["immatriculation"]);
  });

  it("signe et neutre : inchangés, quel que soit le marqueur", () => {
    expect(piecesDeposables("signe", { kbisExige: true })).toEqual([
      "vigilance",
      "immatriculation",
    ]);
    expect(piecesDeposables("signe")).toEqual(["vigilance", "immatriculation"]);
    expect(piecesDeposables("neutre", { kbisExige: true })).toEqual([]);
  });
});

describe("libelleRaisonRegistre", () => {
  it("introuvable / indisponible, et une valeur absente ou inconnue retombe sur le cas général", () => {
    expect(libelleRaisonRegistre("introuvable")).toMatch(/introuvable/i);
    expect(libelleRaisonRegistre("indisponible")).toMatch(/indisponible|répond pas/i);
    expect(libelleRaisonRegistre(undefined)).toMatch(/indisponible ou introuvable/i);
    expect(libelleRaisonRegistre("n'importe quoi")).toMatch(/indisponible ou introuvable/i);
  });
});
