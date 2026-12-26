/** La vue du pilotage ne porte que des nombres : aucun nom ni identifiant d'apporteur n'en sort. */
import { describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ panne: false }));
const signe = new Date("2027-03-02T10:00:00Z");
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: {
      findMany: async () => {
        if (h.panne) throw new Error("base muette");
        return [
          {
            id: "identifiant-apporteur",
            siren: null,
            nom: "Nomfictif",
            email: "fictif@exemple.test",
            noteInterne: null,
            emailHash: "empreinte-fictive",
            submissionId: null,
            signeParApporteurAt: signe,
            signeParSocieteAt: signe,
          },
        ];
      },
    },
    submission: { findMany: async () => [] },
    calendlyEvent: { findMany: async () => [] },
    emailLog: { findMany: async () => [] },
    commissionApporteur: { findMany: async () => [] },
    factureFormation: { findMany: async () => [] },
  },
}));

import { lirePilotage } from "../lecture";
import { lirePeriodePilotage } from "../periode";

const maintenant = new Date("2027-03-17T12:00:00Z");
const mars = lirePeriodePilotage({}, maintenant);

describe("lecture du pilotage", () => {
  it("des nombres, aucun nom ni identifiant", async () => {
    const vue = await lirePilotage(mars, maintenant);
    expect(vue.recrutement?.contratsContresignes).toBe(1);
    expect(vue.activite?.actifs).toBe(0);
    expect(JSON.stringify(vue)).not.toMatch(/fictif|identifiant-apporteur/i);
  });

  it("base en panne : non mesuré, jamais zéro", async () => {
    h.panne = true;
    expect(await lirePilotage(mars, maintenant)).toEqual({
      recrutement: null,
      activite: null,
      courbe: null,
    });
  });
});
