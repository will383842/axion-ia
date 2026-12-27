/** Un dossier d'essai n'ajoute ni candidat, ni visio, ni contrat envoyé, ni vente, ni versement. */
import { describe, expect, it, vi } from "vitest";

const le = new Date("2027-03-03T10:00:00Z");
const dossier = (id: string, noteInterne: string | null, submissionId: string | null) => ({
  id,
  siren: null,
  nom: "x",
  email: "x",
  noteInterne,
  emailHash: `h-${id}`,
  submissionId,
  signeParApporteurAt: null,
  signeParSocieteAt: null,
});
const fiche = (id: string, contactEmailHash: string) => ({
  id,
  contactEmailHash,
  submittedAt: le,
  details: {},
});
const visio = (linkedSubmissionId: string) => ({
  linkedSubmissionId,
  startTime: le,
  status: "completed",
  suivi: { issue: "eu_lieu" },
});
const envoi = (entityId: string) => ({
  template: "apporteur-dossier-lien",
  entityType: "ApporteurReseau",
  entityId,
  sentAt: le,
  jobId: null,
});
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: {
      findMany: async () => [
        dossier("vrai", null, null),
        // « f3 » n'a plus la même empreinte (adresse changée) : reconnue par la candidature d'origine.
        dossier("essai", "ESSAI recette : dossier d'essai", "f3"),
      ],
    },
    submission: {
      findMany: async () => [
        fiche("f1", "h-vrai"),
        fiche("f2", "h-essai"),
        fiche("f3", "h-ancienne"),
      ],
    },
    calendlyEvent: { findMany: async () => [visio("f1"), visio("f2"), visio("f3")] },
    emailLog: { findMany: async () => [envoi("vrai"), envoi("essai")] },
    commissionApporteur: {
      findMany: async () =>
        ["vrai", "essai"].map((apporteurId) => ({
          apporteurId,
          factureId: `facture-${apporteurId}`,
          activite: "formation",
          statut: "versee",
          montantCents: 100,
          verseeAt: le,
          releveMois: "2027-03",
        })),
    },
    factureFormation: {
      findMany: async (arg: { where: { id?: unknown } }) =>
        arg.where.id
          ? ["vrai", "essai"].map((x) => ({
              id: `facture-${x}`,
              devisId: null,
              statut: "payee",
              avoirDeId: null,
              montantHtCents: 1_000,
              emiseAt: le,
              paidAt: le,
            }))
          : [],
    },
  },
}));

import { lirePilotage } from "../lecture";
import { lirePeriodePilotage } from "../periode";

describe("pilotage : dossiers d'essai", () => {
  it("dossiers d'essai écartés partout", async () => {
    const maintenant = new Date("2027-03-17T12:00:00Z");
    const { recrutement, activite, courbe } = await lirePilotage(
      lirePeriodePilotage({}, maintenant),
      maintenant,
    );
    expect(recrutement).toMatchObject({
      candidats: 1,
      visiosReservees: 1,
      visiosTenues: 1,
      contratsEnvoyes: 1,
    });
    expect(activite).toMatchObject({ actifs: 1, ventesHtCents: 1_000, verseCents: 100 });
    expect(courbe?.at(-1)?.cents).toBe(100);
  });
});
