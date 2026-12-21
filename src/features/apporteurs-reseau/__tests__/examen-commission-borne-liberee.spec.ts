/**
 * @vitest-environment node
 * Une présentation dont l'examen a atteint sa borne n'est plus retenue : la règle partagée lit la trace de libération.
 */
import { describe, expect, it, vi } from "vitest";

import { ACTION_EXAMEN_VIREMENT_LIBERE, etatExamenPresentations } from "../examen-commission";

const RECUE = new Date("2026-10-03T08:00:00Z");
function db(traces: unknown[]) {
  return {
    teamMemberDemande: {
      findMany: async () => [{ id: "d1", presentationId: "p1", appelContactId: "l1" }],
    },
    teamMemberDemandeAppel: {
      findMany: async () => [
        { id: "l1", demandeId: "d1", declareAt: RECUE, controle: "doute", controleAt: RECUE },
      ],
    },
    presentationEntreprise: { findMany: async () => [{ id: "p1", recueAt: RECUE }] },
    apporteurAffectationForcee: { findMany: async () => [] },
    teamMemberEvent: { findMany: vi.fn(async () => traces) },
  } as never;
}

describe("examen sans décision à sa borne", () => {
  it("sans trace : la présentation reste retenue", async () => {
    const e = await etatExamenPresentations(db([]));
    expect([...e.enExamen]).toEqual(["p1"]);
  });
  it("avec la trace de libération : le virement n'est plus retenu (à verser)", async () => {
    const d = db([{ details: { demandeId: "d1", presentationId: "p1" } }]);
    const e = await etatExamenPresentations(d);
    expect(e.enExamen.size).toBe(0);
    expect(ACTION_EXAMEN_VIREMENT_LIBERE).toBe("demande.examen_virement_libere");
  });
});
