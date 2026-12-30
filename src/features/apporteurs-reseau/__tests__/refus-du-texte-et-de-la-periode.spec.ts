// P5 : ce que la publication refusera le jour dit se dit dès la programmation.
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { refusDuTexteEtDeLaPeriode } from "../challenge-refus-texte";

const brouillon = {
  produit: "journee-ia",
  produitsEligibles: ["journee-ia"],
  reglement: "Une Journée trouvée par Axion-IA.com ne compte pas pour la prime.",
  debutLe: new Date("2027-03-01"),
  finLe: new Date("2027-03-31"),
  niveau: null,
};
const paliers = [{ marche: 1, seuil: 2, montantHtCents: 60_000 }];
const base = (autres: unknown[] = []) =>
  ({ challengeApporteur: { findMany: async () => autres } }) as never;
const publie = {
  statut: "publie",
  publieAt: new Date("2027-01-01"),
  archiveAt: null,
  debutLe: new Date("2027-03-15"),
  finLe: new Date("2027-04-15"),
  niveau: null,
};

describe("refusDuTexteEtDeLaPeriode", () => {
  it("règle complète : aucun refus", async () => {
    expect(await refusDuTexteEtDeLaPeriode(base(), brouillon, paliers)).toBeNull();
  });
  it("formation", async () => {
    const c = { ...brouillon, produit: "formation", produitsEligibles: ["formation"] };
    expect(await refusDuTexteEtDeLaPeriode(base(), c, paliers)).toBe("formation");
  });
  it("phrase d'origine non reconnue", async () => {
    const c = { ...brouillon, reglement: "Une Journée que nous avons trouvée ne compte pas." };
    expect(await refusDuTexteEtDeLaPeriode(base(), c, paliers)).toBe("origine_non_lue");
  });
  it("chevauchement d'un challenge publié", async () => {
    expect(await refusDuTexteEtDeLaPeriode(base([publie]), brouillon, paliers)).toBe("chevauche");
  });
});
