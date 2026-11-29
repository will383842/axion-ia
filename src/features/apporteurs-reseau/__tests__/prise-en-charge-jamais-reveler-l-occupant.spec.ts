// Art. 3.5 : « l'effet pour l'Apporteur est le même quel que soit l'occupant, et la Société ne
// révèle jamais qui occupe une entreprise donnée ». Une entreprise prise en charge par la Société
// reste, pour l'apporteur, simplement « pas disponible » : jamais d'identité d'occupant.
import { beforeEach, describe, expect, it, vi } from "vitest";

import { LIBELLE_ETAT_DECLARATION } from "../declaration-regles";

const etat = vi.hoisted(() => ({
  actives: [] as Array<Record<string, unknown>>,
  terminees: [] as Array<Record<string, unknown>>,
  reservations: [] as Array<Record<string, unknown>>,
  prises: [] as Array<Record<string, unknown>>,
}));

vi.mock("server-only", () => ({}));
vi.mock("../etablissement-presentation", async (orig) => {
  const vrai = await orig<typeof import("../etablissement-presentation")>();
  return {
    ...vrai,
    lireEtablissements: async (ids: readonly string[]) =>
      new Map(ids.map((id) => [id, vrai.AVANT_2_6] as const)),
  };
});
vi.mock("@/lib/prisma", () => ({
  prisma: {
    presentationReservation: { findMany: vi.fn(async () => etat.reservations) },
    presentationEntreprise: {
      findMany: vi.fn(async (a: { where: { statut: unknown } }) =>
        (a.where.statut as { in?: string[] }).in ? etat.actives : etat.terminees,
      ),
    },
    priseEnChargeSociete: { findMany: vi.fn(async () => etat.prises) },
  },
}));

import { prisma } from "@/lib/prisma";
import { perimetreOccupe } from "../occupation";

const MAINT = new Date("2026-11-20T10:00:00Z");
const P = { siren: "123456782", siret: "12345678200017", entreprise: false };

beforeEach(() => {
  etat.actives = [];
  etat.terminees = [];
  etat.reservations = [];
  etat.prises = [];
});

describe("prise en charge — jamais révéler l'occupant", () => {
  it("perimetreOccupe ne rend qu'un booléen, pas l'identité de l'occupant", async () => {
    etat.prises = [
      {
        siret: "12345678200017",
        enregistreeAt: new Date("2026-11-01T10:00:00Z"),
        reserveeJusquAt: new Date("2026-12-30T22:59:59.999Z"),
        protegeeJusquAt: null,
        echueAt: null,
      },
    ];
    expect(typeof (await perimetreOccupe(prisma as never, P, MAINT))).toBe("boolean");
  });

  it("les états montrés à l'apporteur restent génériques : « pas disponible », sans « Société »", () => {
    expect(LIBELLE_ETAT_DECLARATION.non_disponible).toBe("Non disponible");
    expect(LIBELLE_ETAT_DECLARATION.en_attente).toBe(
      "En attente (l'entreprise n'est pas disponible pour le moment)",
    );
    for (const libelle of [
      LIBELLE_ETAT_DECLARATION.non_disponible,
      LIBELLE_ETAT_DECLARATION.en_attente,
    ]) {
      expect(libelle).not.toMatch(/prise en charge|Société|Societe|occupant|apporteur/i);
    }
  });
});
