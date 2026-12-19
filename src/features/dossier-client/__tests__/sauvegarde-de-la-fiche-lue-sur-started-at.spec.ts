/**
 * La fiche client lit la dernière sauvegarde sur `startedAt`, pas sur `finishedAt` : le script de
 * sauvegarde du VPS n'envoie jamais `finishedAt`, la ligne est donc enregistrée avec NULL.
 * Avant : « aucune sauvegarde réussie de la base trouvée » alors qu'un dump réussit chaque jour.
 */
import { describe, expect, it, vi } from "vitest";

const { DEMARRE, backupRun } = vi.hoisted(() => {
  const demarre = new Date("2026-12-17T02:00:00Z");
  // Une ligne BackupRun postgres / success dont finishedAt est NULL (comme l'ingestion la pose).
  return {
    DEMARRE: demarre,
    backupRun: {
      findFirst: async (args: { where: { finishedAt?: unknown } }) =>
        args.where.finishedAt !== undefined
          ? null // un filtre sur finishedAt ne retrouve rien
          : { startedAt: demarre, finishedAt: null },
    },
  };
});

vi.mock("@/lib/prisma", () => ({
  prisma: {
    questionnaireAvantAudit: {
      findMany: async () => [
        {
          id: "q1",
          creeLe: new Date("2026-12-01T00:00:00Z"),
          envoyeLe: new Date("2026-12-02T00:00:00Z"),
          luLe: null,
          expireLe: null,
          closLe: null,
          rencontre: null,
          envois: [],
        },
      ],
    },
    emailLog: { findMany: async () => [] },
    backupRun,
  },
}));
vi.mock("@/features/questionnaire-preaudit/de-la-fiche", () => ({
  fichesCouvertes: async () => [],
  questionnairesDesFiches: () => ({}),
}));
vi.mock("@/features/questionnaire-preaudit/suivi-par-personne", () => ({
  lireSuiviParPersonne: async () => new Map(),
}));

import { lireQuestionnairesDeLaFiche } from "../questionnaires-de-la-fiche";

describe("fiche client : dernière sauvegarde", () => {
  it("une sauvegarde postgres réussie sans finishedAt compte, datée de startedAt", async () => {
    const [q] = await lireQuestionnairesDeLaFiche("c1");
    expect(q?.derniereSauvegarde).toEqual(DEMARRE);
  });
});
