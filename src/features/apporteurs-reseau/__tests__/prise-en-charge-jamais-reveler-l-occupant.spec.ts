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
  envoyes: [] as Array<Record<string, unknown>>,
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: unknown) => v,
  encryptPii: (v: unknown) => v,
}));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("../envois", () => ({
  envoyer: vi.fn(async (e: Record<string, unknown>) => {
    etat.envoyes.push(e);
    return "envoye";
  }),
}));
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
import { passerFileAttente } from "../file-attente";
import { finDuNiemeJourParis } from "../regles";
import { creerFaux, ligne, presentation } from "./file-attente-faux";

const MAINT = new Date("2026-11-20T10:00:00Z");
const P = { siren: "123456782", siret: "12345678200017", entreprise: false };

beforeEach(() => {
  etat.actives = [];
  etat.terminees = [];
  etat.reservations = [];
  etat.prises = [];
  etat.envoyes = [];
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

describe("prise en charge — le premier rang n'apprend jamais pourquoi l'entreprise était prise", () => {
  const OCCUPANT = /prise en charge|Soci[ée]t[ée]|Axion IA SAS|occupant|préposé/i;

  it("l'e-mail du premier rang part SEULEMENT après la fin du repos, et ne nomme aucun occupant", async () => {
    const echueAt = new Date("2026-12-31T10:00:00Z");
    const finRepos = finDuNiemeJourParis(echueAt, 30);
    etat.prises = [
      {
        siret: "12345678200017",
        enregistreeAt: new Date("2026-11-01T10:00:00Z"),
        reserveeJusquAt: new Date("2026-12-30T22:59:59.999Z"),
        protegeeJusquAt: null,
        echueAt,
        rendezVousPrisAt: null,
      },
    ];
    const { db } = creerFaux({ file: [ligne({ id: "a" })], presentations: [presentation("P-a")] });
    const bilan = () => ({ erreurs: 0 }) as { erreurs: number } & Record<string, number>;

    // Pendant le repos : le VRAI perimetreOccupe dit « occupé », sans identité, et rien n'est envoyé.
    const pendant = new Date(finRepos.getTime() - 3_600_000);
    const occupe = await perimetreOccupe(db, P, pendant);
    expect(occupe).toBe(true);
    await passerFileAttente(pendant, bilan(), db);
    expect(etat.envoyes).toHaveLength(0);

    // Après le repos : un seul e-mail, sans mention de la Société ni d'une prise en charge.
    const apres = new Date(finRepos.getTime() + 3_600_000);
    expect(await perimetreOccupe(db, P, apres)).toBe(false);
    await passerFileAttente(apres, bilan(), db);
    expect(etat.envoyes).toHaveLength(1);
    expect(JSON.stringify(etat.envoyes[0])).not.toMatch(OCCUPANT);
  });
});
