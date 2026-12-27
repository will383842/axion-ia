/** Contrat terminé : la date de la commande, la protection et la réservation sont bien LUES en base. */
import { expect, it, vi } from "vitest";

const fin = new Date("2026-08-01T00:00:00Z");
const avant = new Date("2026-06-30T10:00:00Z");
const apres = new Date("2026-09-10T10:00:00Z");
const plusTard = new Date("2026-11-01T00:00:00Z");

const commission = (cas: string, protegeeJusquAt: Date | null = fin) => ({
  apporteurId: "fini",
  factureId: cas,
  activite: "formation",
  palier: null,
  statut: "due",
  montantCents: 100,
  autofactureNumero: null,
  parrainage: false,
  presentationId: cas,
  presentation: { protegeeJusquAt },
  verseeAt: null,
  releveMois: null,
});
// Toutes les factures partent après la fin : seule la signature du devis distingue « avant ».
const facture = (id: string, acceptedAt: Date | null) => ({
  id,
  devisId: null,
  devis: acceptedAt ? { acceptedAt } : null,
  statut: "emise",
  avoirDeId: null,
  montantHtCents: 1_000,
  emiseAt: apres,
  paidAt: null,
});

vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: {
      findMany: async () => [
        {
          id: "fini",
          siren: null,
          prenom: "Prenom",
          nom: "Nom",
          email: "fictif@exemple.test",
          noteInterne: null,
          emailHash: "fini",
          submissionId: null,
          statut: "resilie",
          resilieAt: fin,
          effaceLe: null,
          signeParApporteurAt: avant,
          signeParSocieteAt: avant,
        },
      ],
    },
    submission: { findMany: async () => [] },
    calendlyEvent: { findMany: async () => [] },
    emailLog: { findMany: async () => [] },
    presentationReservation: {
      findMany: async () => [{ presentationId: "reservee", reserveeJusquAt: plusTard }],
    },
    commissionApporteur: {
      findMany: async () => [
        commission("signee-avant"),
        commission("protegee", plusTard),
        commission("reservee", null),
        commission("signee-apres"),
        commission("sans-devis"),
      ],
    },
    factureFormation: {
      findMany: async (a: { where: { avoirDeId?: unknown } }) =>
        a.where.avoirDeId
          ? []
          : [
              facture("signee-avant", avant),
              facture("protegee", apres),
              facture("reservee", apres),
              facture("signee-apres", apres),
              facture("sans-devis", null),
            ],
    },
  },
}));

import { lirePilotage } from "../lecture";
import { lirePeriodePilotage } from "../periode";

it("seules les commandes d'après la fin, ni protégées ni réservées, sont signalées", async () => {
  const maintenant = new Date("2026-12-15T10:00:00Z");
  const vue = await lirePilotage(lirePeriodePilotage({}, maintenant), maintenant);
  expect(vue.incoherences).toEqual([
    expect.objectContaining({ regle: "resilie-commission-ouverte", nombre: 2, fiches: [] }),
  ]);
});
