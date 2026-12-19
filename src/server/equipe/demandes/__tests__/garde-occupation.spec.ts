/**
 * @vitest-environment node
 */
// Verdict n° 3 (C4), avenant [X].10 : les quinze jours du premier rang (art. 3.5) interdisent l'offre ET l'acceptation.
import { beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({ fenetreAutre: false, premierRang: false }));
const appels = vi.hoisted(() => ({ fenetre: [] as unknown[][], premier: [] as unknown[][] }));

vi.mock("@/features/apporteurs-reseau/occupation", () => ({
  lireAutresOccupants: async () => ({ autres: [], reservations: new Map() }),
}));
vi.mock("@/features/apporteurs-reseau/reservation-presentation", () => ({
  lireReservations: async () => new Map(),
}));
vi.mock("@/features/apporteurs-reseau/regle-attribution", () => ({
  presentationOccupe: () => false,
  versReservationProvisoire: () => null,
}));
vi.mock("@/features/apporteurs-reseau/file-attente", () => ({
  fenetreOuverteParUnAutre: async (...a: unknown[]) => {
    appels.fenetre.push(a);
    return etat.fenetreAutre;
  },
}));
vi.mock("@/features/apporteurs-reseau/reponse-presentation", () => ({
  premierRangEnAttenteQuiSeraitInforme: async (...a: unknown[]) => {
    appels.premier.push(a);
    return etat.premierRang;
  },
}));

import { occupeeParUnAutre } from "../garde-occupation";

const NOW = new Date("2026-12-17T10:00:00Z");
const e = { siren: "123456789", siret: "12345678900011", apporteurId: "a1", maintenant: NOW };
const db = { teamMemberDemande: { findMany: async () => [] } } as never;

beforeEach(() => {
  etat.fenetreAutre = false;
  etat.premierRang = false;
  appels.fenetre = [];
  appels.premier = [];
});

describe("occupeeParUnAutre : quinze jours du premier rang", () => {
  it("rien d'autre : libre", async () => {
    expect(await occupeeParUnAutre(db, e)).toBe(false);
  });

  it("une ligne `informee` d'un autre court encore : occupée (offre refusée, acceptation refusée)", async () => {
    etat.fenetreAutre = true;
    expect(await occupeeParUnAutre(db, e)).toBe(true);
  });

  it("un premier rang en attente serait informé maintenant : occupée", async () => {
    etat.premierRang = true;
    expect(await occupeeParUnAutre(db, e)).toBe(true);
  });

  it("les deux contrôles lisent le MÊME périmètre (SIREN, SIRET, exclut l'apporteur lui-même, à l'instant donné)", async () => {
    await occupeeParUnAutre(db, e);
    expect(appels.fenetre[0]![0]).toEqual({ siren: "123456789", apporteurId: "a1" });
    expect(appels.fenetre[0]![1]).toMatchObject({ siret: "12345678900011", entreprise: false });
    expect(appels.fenetre[0]![2]).toBe(NOW);
    expect(appels.premier[0]![1]).toEqual({ siren: "123456789", apporteurId: "a1" });
    expect(appels.premier[0]![2]).toMatchObject({ siret: "12345678900011", entreprise: false });
  });
});
