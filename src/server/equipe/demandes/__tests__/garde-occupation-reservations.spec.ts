/**
 * @vitest-environment node
 */
// `occupeeParUnAutre` lit les réservations avec le client REÇU (celui de la transaction de l'appelant), jamais le global.
import { describe, expect, it, vi } from "vitest";

const recu = vi.hoisted(() => ({ args: [] as unknown[][] }));

vi.mock("@/features/apporteurs-reseau/occupation", () => ({
  lireAutresOccupants: async () => ({
    autres: [{ id: "p1", statut: "reservee", protegeeJusquAt: null, recueAt: new Date() }],
    reservations: new Map(),
  }),
}));
vi.mock("@/features/apporteurs-reseau/reservation-presentation", () => ({
  lireReservations: async (...a: unknown[]) => {
    recu.args.push(a);
    return new Map();
  },
}));
vi.mock("@/features/apporteurs-reseau/regle-attribution", () => ({
  presentationOccupe: () => false,
  versReservationProvisoire: () => null,
}));
vi.mock("@/features/apporteurs-reseau/file-attente", () => ({
  fenetreOuverteParUnAutre: async () => false,
}));
vi.mock("@/features/apporteurs-reseau/reponse-presentation", () => ({
  premierRangEnAttenteQuiSeraitInforme: async () => false,
}));
vi.mock("@/features/apporteurs-reseau/option-appel", () => ({
  optionAppelOccupe: async () => false,
}));

import { occupeeParUnAutre } from "../garde-occupation";

describe("occupeeParUnAutre : le client de la transaction", () => {
  it("passe le db reçu à lireReservations", async () => {
    const db = { presentationReservation: { findMany: async () => [] } };
    await occupeeParUnAutre(db as never, {
      siren: "123456789",
      siret: null,
      apporteurId: "a",
      maintenant: new Date(),
    });
    expect(recu.args).toHaveLength(1);
    expect(recu.args[0]![1]).toBe(db);
  });
});
