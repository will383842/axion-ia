// Un nouveau cycle met des textes en vigueur : la date de la fiche avance dans la même transaction.
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ reprendre: vi.fn(), dossier: vi.fn() }));

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/server/content-gen/pages-collaborateurs/appel-modele", () => ({
  appelerModele: vi.fn(),
}));
vi.mock("@/server/content-gen/pages-collaborateurs/examen/reprendre", () => ({
  reprendreSections: m.reprendre,
}));
vi.mock("@/server/equipe/examen/dossier", () => ({ construireDossierPage: m.dossier }));
vi.mock("@/server/equipe/textes/lecture", () => ({ lireTextesEnVigueur: async () => ({}) }));

import { refaireSections } from "../refaire";

function base(count: number) {
  const tx = {
    teamMemberTexte: { updateMany: vi.fn().mockResolvedValue({ count }) },
    teamMember: { update: vi.fn().mockResolvedValue({}) },
  };
  const db = {
    teamPageExamen: {
      findUnique: async () => ({
        raisons: [{ section: "presentation", code: "seo_sujet_flou", gravite: "majeur" }],
      }),
    },
    teamMember: {
      findUnique: async () => ({
        citySlug: null,
        departmentCode: "69",
        afficherVille: false,
        categoryAnswers: {},
      }),
    },
    $transaction: vi.fn(async (f: (t: typeof tx) => Promise<unknown>) => f(tx)),
  };
  return { db, tx };
}

const ENTREE = { memberId: "m1", examenId: "e1", ameliorationId: "a1" };
const lancer = (db: unknown) => refaireSections(ENTREE, db as never);

beforeEach(() => {
  m.dossier.mockResolvedValue({ dossier: { sections: {}, secteurs: [] } });
  m.reprendre.mockResolvedValue({
    propositions: ["t1"],
    retenues: { presentation: "x" },
    plafond: null,
    coutUsd: 0,
  });
});

describe("refaireSections : date de la fiche", () => {
  it("des textes passent en vigueur : updatedAt avance dans la transaction", async () => {
    const { db, tx } = base(1);
    await lancer(db);
    expect(db.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.teamMember.update).toHaveBeenCalledWith({
      where: { id: "m1" },
      data: { updatedAt: expect.any(Date) },
    });
  });
  it("aucune ligne changée : la date ne bouge pas", async () => {
    const { db, tx } = base(0);
    await lancer(db);
    expect(tx.teamMember.update).not.toHaveBeenCalled();
  });
});
