// Une Journée comptée à la main (lot 5-D12) passe la date limite de paiement, et elle seule.
import { describe, expect, it } from "vitest";

import { compterParApporteur, type JourneeLue } from "../challenge-constat";

const A = "11111111-1111-4111-8111-111111111111";
const F = "22222222-2222-4222-8222-222222222222";
const enRetard: JourneeLue = {
  apporteurId: A,
  factureId: F,
  numero: "FAC-ESSAI",
  jourFacture: "2027-03-10",
  journees: 2,
  payeeIntegralementLe: "2027-05-20",
  netHtCents: 200_000,
};
const periode = {
  debutLe: "2027-03-01",
  finLe: "2027-03-31",
  paiementJusquAu: "2027-04-30",
  seuil: 1,
};
const nombre = (l: Partial<JourneeLue>, p: object = {}) =>
  compterParApporteur([{ ...enRetard, ...l }], { ...periode, ...p }).get(A)?.nbJournees ?? 0;
const fenetre = { debutLe: "2027-03-05", finLe: "2027-03-20", paiementJusquAu: "2027-04-15" };

describe("Journée comptée à la main", () => {
  it("payée après la date limite : comptée si une personne l'a décidé, sinon non", () => {
    expect(nombre({})).toBe(0);
    expect(nombre({ forcee: true })).toBe(2);
  });
  it("jamais payée : non comptée, même à la main", () => {
    expect(nombre({ forcee: true, payeeIntegralementLe: null })).toBe(0);
  });
  it("fenêtre personnelle : sa date limite est levée, pas ses jours ; challenge non ouvert : rien", () => {
    expect(nombre({ forcee: true }, { fenetres: new Map([[A, fenetre]]) })).toBe(2);
    expect(
      nombre({ forcee: true, jourFacture: "2027-03-25" }, { fenetres: new Map([[A, fenetre]]) }),
    ).toBe(0);
    expect(nombre({ forcee: true }, { fenetres: new Map([[A, null]]) })).toBe(0);
  });
  it("déjà prises par une autre prime : seul le reste compte", () => {
    const prises = (n: number) => ({ prises: new Map([[A, new Map([[F, n]])]]) });
    expect(nombre({ forcee: true }, prises(1))).toBe(1);
    expect(nombre({ forcee: true }, prises(2))).toBe(0);
  });
});
