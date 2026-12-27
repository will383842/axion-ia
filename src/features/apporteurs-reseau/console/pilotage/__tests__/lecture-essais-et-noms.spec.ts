/** Dossiers d'essai écartés des groupes et des incohérences ; un nom illisible ne cache pas la rubrique. */
import { expect, it, vi } from "vitest";

const signe = new Date("2027-01-10T10:00:00Z");
const fiche = (id: string, x: object = {}) => ({
  id,
  siren: null,
  prenom: "Prenom",
  nom: `Nom ${id}`,
  email: "fictif@exemple.test",
  noteInterne: null,
  emailHash: id,
  submissionId: null,
  statut: "signe",
  resilieAt: null,
  effaceLe: null,
  signeParApporteurAt: signe,
  signeParSocieteAt: signe,
  ...x,
});
const commission = (apporteurId: string) => ({
  apporteurId,
  factureId: "f",
  activite: "formation",
  palier: null,
  statut: "versee",
  montantCents: 100,
  autofactureNumero: null,
  parrainage: false,
  presentationId: null,
  presentation: null,
  verseeAt: signe,
  releveMois: "2027-01",
});
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: {
      findMany: async () => [
        fiche("vrai", { nom: "enc:v1:illisible" }),
        fiche("essai", { noteInterne: "ESSAI recette du jour" }),
      ],
    },
    submission: { findMany: async () => [] },
    calendlyEvent: { findMany: async () => [] },
    emailLog: { findMany: async () => [] },
    presentationReservation: { findMany: async () => [] },
    commissionApporteur: { findMany: async () => [commission("vrai"), commission("essai")] },
    factureFormation: {
      findMany: async (a: { where: { avoirDeId?: unknown } }) =>
        a.where.avoirDeId
          ? []
          : [
              {
                id: "f",
                devisId: null,
                devis: null,
                statut: "payee",
                avoirDeId: null,
                montantHtCents: 5_000,
                emiseAt: signe,
                paidAt: signe,
              },
            ],
    },
  },
}));

import { lirePilotage } from "../lecture";
import { lirePeriodePilotage } from "../periode";

it("essai écarté partout, nom illisible signalé sans tout cacher", async () => {
  const maintenant = new Date("2027-01-20T10:00:00Z");
  const vue = await lirePilotage(lirePeriodePilotage({}, maintenant), maintenant, {
    avecNoms: true,
  });
  expect(vue.cohortes?.map((c) => c.effectif)).toEqual([1]);
  expect(vue.activite).toMatchObject({ actifs: 1, ventesHtCents: 5_000 });
  expect(vue.incoherences).toEqual([
    expect.objectContaining({
      regle: "versee-sans-autofacture",
      nombre: 1,
      fiches: [{ id: "vrai", nom: "Prenom (illisible)" }],
    }),
  ]);
});
