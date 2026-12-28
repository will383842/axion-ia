/**
 * « Retours en attente » : un questionnaire envoyé sur un essai n'attend personne,
 * le même sur une session réelle reste à relancer.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { correspond, type Ligne } from "../essai/__tests__/_base-en-memoire";

const etat = vi.hoisted(() => ({ lignes: [] as Record<string, unknown>[] }));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    questionnaire: {
      findMany: async ({ where }: { where: unknown }) =>
        etat.lignes.filter((l) => correspond(l as Ligne, where)),
    },
  },
}));

import { listerRetoursEnAttente } from "./retours-en-attente";

const ligne = (id: string, inscription: boolean, session: boolean) => ({
  id,
  type: "satisfaction_chaud",
  reponduAt: null,
  envoyeAt: new Date(),
  relanceCount: 0,
  derniereRelanceAt: null,
  enrollment: {
    estTestInterne: inscription,
    trainee: { nom: "N", prenom: "P" },
    session: { id: "s", numero: "N", titreSession: "T", client: null, estTestInterne: session },
  },
});

describe("listerRetoursEnAttente", () => {
  beforeEach(() => {
    etat.lignes = [];
  });

  it("🔴 seule l'inscription réelle remonte", async () => {
    etat.lignes = [
      ligne("reelle", false, false),
      ligne("inscription-essai", true, false),
      ligne("session-essai", false, true),
    ];
    expect((await listerRetoursEnAttente()).map((r) => r.questionnaireId)).toEqual(["reelle"]);
  });
});
