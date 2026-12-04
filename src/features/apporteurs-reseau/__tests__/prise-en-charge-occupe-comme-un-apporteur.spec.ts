// `perimetreOccupe` compte une prise en charge VIVANTE de la Société, dans les mêmes bornes qu'un
// apporteur (art. 3.5) : 60 jours, protection de six mois, 30 jours de repos après l'échéance.
import { beforeEach, describe, expect, it, vi } from "vitest";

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
const occupe = () => perimetreOccupe(prisma as never, P, MAINT);

function prise(o: Record<string, unknown>): Record<string, unknown> {
  return {
    siret: "12345678200017",
    enregistreeAt: new Date("2026-11-01T10:00:00Z"),
    reserveeJusquAt: new Date("2026-12-30T22:59:59.999Z"),
    protegeeJusquAt: null,
    echueAt: null,
    rendezVousPrisAt: null,
    ...o,
  };
}

beforeEach(() => {
  etat.actives = [];
  etat.terminees = [];
  etat.reservations = [];
  etat.prises = [];
});

describe("perimetreOccupe — prise en charge Société", () => {
  it("dans ses 60 jours : occupé, comme un apporteur", async () => {
    etat.prises = [prise({})];
    expect(await occupe()).toBe(true);
  });

  it("protégée six mois : occupée jusqu'au terme, libre ensuite", async () => {
    etat.prises = [prise({ protegeeJusquAt: new Date("2026-11-25T10:00:00Z") })];
    expect(await occupe()).toBe(true);
    etat.prises = [prise({ protegeeJusquAt: new Date("2026-11-19T10:00:00Z") })];
    expect(await occupe()).toBe(false);
  });

  it("échue sans validation : occupée pendant ses 30 jours de repos, libre ensuite", async () => {
    etat.prises = [
      prise({
        reserveeJusquAt: new Date("2026-10-30T22:59:59.999Z"),
        echueAt: new Date("2026-11-10T00:00:00Z"),
      }),
    ];
    expect(await occupe()).toBe(true);
    etat.prises = [
      prise({
        reserveeJusquAt: new Date("2026-10-30T22:59:59.999Z"),
        echueAt: new Date("2026-10-01T00:00:00Z"),
      }),
    ];
    expect(await occupe()).toBe(false);
  });

  it("un rendez-vous PRIS pendant les 60 jours, pas encore tenu : occupée après le terme", async () => {
    // Les 60 jours sont passés, mais le rendez-vous pris dans la fenêtre peut encore valider :
    // un apporteur ne doit pas pouvoir saisir l'entreprise entre-temps.
    etat.prises = [
      prise({
        reserveeJusquAt: new Date("2026-11-10T22:59:59.999Z"),
        rendezVousPrisAt: new Date("2026-11-05T10:00:00Z"),
      }),
    ];
    expect(await occupe()).toBe(true);
    // Pris APRÈS la réservation : il ne garde plus rien.
    etat.prises = [
      prise({
        reserveeJusquAt: new Date("2026-11-10T22:59:59.999Z"),
        rendezVousPrisAt: new Date("2026-11-15T10:00:00Z"),
      }),
    ];
    expect(await occupe()).toBe(false);
  });

  it("un SIRET différent de la même entreprise ne bloque pas ce SIRET", async () => {
    etat.prises = [prise({ siret: "12345678200025" })];
    expect(await occupe()).toBe(false);
  });

  it("une prise en charge de toute l'entreprise (SIRET null) bloque un SIRET", async () => {
    etat.prises = [prise({ siret: null })];
    expect(await occupe()).toBe(true);
  });
});
