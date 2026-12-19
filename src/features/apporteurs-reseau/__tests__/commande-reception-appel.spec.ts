/**
 * Commande signée entre la RÉCEPTION d'une demande `appel_v4` et la déclaration : couverte, pour la présentation née
 * de cette demande par un contact déclaré à temps seulement. Le rang entre deux apporteurs reste la date de déclaration.
 */
import { describe, expect, it } from "vitest";

import { presentationPourEtablissement } from "../passage-quotidien";
import { commandeCouverte, debutDeLIntervalle } from "../regles";

const RECEPTION = new Date("2026-12-10T09:00:00Z");
const DECLARATION = new Date("2026-12-10T14:00:00Z");
const FIN = new Date("2027-02-08T22:59:59.999Z");
const h = (base: Date, heures: number) => new Date(base.getTime() + heures * 3_600_000);

const reservee = (o: Partial<Parameters<typeof commandeCouverte>[0]> = {}) =>
  commandeCouverte({
    signeeAt: h(RECEPTION, 2),
    recueAt: DECLARATION,
    confirmee: false,
    protegeeJusquAt: null,
    reservation: { reserveeJusquAt: FIN, statut: "reservee" },
    receptionDemandeAppel: RECEPTION,
    ...o,
  });

describe("commandeCouverte et la réception d'une demande appel_v4", () => {
  it("signature avant la réception : rien", () => {
    expect(reservee({ signeeAt: h(RECEPTION, -1) })).toBe(false);
  });
  it("signature entre la réception et la déclaration : couverte", () => {
    expect(reservee()).toBe(true);
    expect(reservee({ signeeAt: RECEPTION })).toBe(true);
  });
  it("déclaration tardive (aucune réception lue) : règle ordinaire, rien", () => {
    expect(reservee({ receptionDemandeAppel: null })).toBe(false);
    expect(
      commandeCouverte({
        signeeAt: h(RECEPTION, 2),
        recueAt: DECLARATION,
        confirmee: false,
        protegeeJusquAt: null,
        reservation: { reserveeJusquAt: FIN, statut: "reservee" },
      }),
    ).toBe(false);
  });
  it("devis émis avant la réception : règle ordinaire (non couverte)", () => {
    expect(reservee({ devisEmisAt: h(RECEPTION, -1) })).toBe(false);
    // Devis émis entre la réception et la déclaration : couverte.
    expect(reservee({ devisEmisAt: h(RECEPTION, 1) })).toBe(true);
  });
  it("une réception illisible ou postérieure à la saisie ne déplace rien", () => {
    expect(debutDeLIntervalle(DECLARATION, new Date(Number.NaN))).toBe(DECLARATION.getTime());
    expect(debutDeLIntervalle(DECLARATION, h(DECLARATION, 1))).toBe(DECLARATION.getTime());
    expect(reservee({ receptionDemandeAppel: h(DECLARATION, 1) })).toBe(false);
  });
  it("présentation confirmée (rendez-vous tenu) : la commande entre réception et déclaration est couverte", () => {
    expect(
      reservee({
        confirmee: true,
        protegeeJusquAt: FIN,
        reservation: null,
      }),
    ).toBe(true);
    expect(
      reservee({
        confirmee: true,
        protegeeJusquAt: FIN,
        reservation: null,
        receptionDemandeAppel: null,
      }),
    ).toBe(false);
  });
});

describe("rang entre deux apporteurs : toujours la date de déclaration", () => {
  const base = {
    siren: "123456782",
    denomination: "x",
    confirmeeAt: null,
    protegeeJusquAt: null,
    reservation: { reserveeJusquAt: FIN, statut: "reservee" },
  };
  it("un autre apporteur réservataire qui couvre la signature passe devant : rien pour le titulaire", () => {
    const autre = { ...base, id: "b", apporteurId: "B", recueAt: h(RECEPTION, 1) };
    const titulaire = {
      ...base,
      id: "a",
      apporteurId: "A",
      recueAt: DECLARATION,
      receptionDemandeAppel: RECEPTION,
    };
    const r = presentationPourEtablissement([titulaire, autre], new Map(), h(RECEPTION, 2), null);
    expect(r && "presentation" in r ? r.presentation.id : null).toBe("b");
  });
  it("seul le titulaire couvre (autre déclaré après la signature) : le titulaire", () => {
    const autre = { ...base, id: "b", apporteurId: "B", recueAt: h(RECEPTION, 3) };
    const titulaire = {
      ...base,
      id: "a",
      apporteurId: "A",
      recueAt: DECLARATION,
      receptionDemandeAppel: RECEPTION,
    };
    const r = presentationPourEtablissement([autre, titulaire], new Map(), h(RECEPTION, 2), null);
    expect(r && "presentation" in r ? r.presentation.id : null).toBe("a");
  });
});
