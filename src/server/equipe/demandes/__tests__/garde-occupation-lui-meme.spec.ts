/**
 * @vitest-environment node
 */
// Lot L4, relecture Opus n° 1 : l'apporteur qui tient DÉJÀ l'entreprise par sa propre présentation ne se voit pas
// reprendre l'entreprise (aucun blocage). Données inventées.
import { beforeEach, describe, expect, it, vi } from "vitest";

const res = vi.hoisted(() => ({ map: new Map<string, { reserveeJusquAt: Date }>() }));
vi.mock("@/features/apporteurs-reseau/reservation-presentation", () => ({
  lireReservations: async () => res.map,
}));
vi.mock("@/features/apporteurs-reseau/occupation", () => ({ lireAutresOccupants: vi.fn() }));

import { occupeeParLuiMeme } from "../garde-occupation";

type Ligne = {
  id: string;
  apporteurId: string;
  siren: string;
  personneEmailHash: string | null;
  statut: string;
  recueAt: Date;
  protegeeJusquAt: Date | null;
};
const h = { lignes: [] as Ligne[], where: null as null | Record<string, unknown> };
const db = {
  presentationEntreprise: {
    findMany: async (a: { where: Record<string, unknown> }) => {
      h.where = a.where;
      const w = a.where as {
        apporteurId: string;
        siren?: string;
        personneEmailHash?: string;
        statut: { in: string[] };
        recueAt: { lte: Date };
      };
      return h.lignes.filter(
        (l) =>
          l.apporteurId === w.apporteurId &&
          (w.siren === undefined || l.siren === w.siren) &&
          (w.personneEmailHash === undefined || l.personneEmailHash === w.personneEmailHash) &&
          w.statut.in.includes(l.statut) &&
          l.recueAt.getTime() <= w.recueAt.lte.getTime(),
      );
    },
  },
} as never;

const RECU = new Date("2026-08-05T10:00:00Z");
const e = {
  apporteurId: "APP1",
  siren: "123456782" as string | null,
  empreinteEmail: null as string | null,
  recuAt: RECU,
  maintenant: new Date("2026-08-05T10:00:00Z"),
};
const ligne = (o: Partial<Ligne> = {}): Ligne => ({
  id: "P1",
  apporteurId: "APP1",
  siren: "123456782",
  personneEmailHash: null,
  statut: "reservee",
  recueAt: new Date("2026-08-01T00:00:00Z"),
  protegeeJusquAt: null,
  ...o,
});

beforeEach(() => {
  h.lignes = [];
  h.where = null;
  res.map = new Map();
});

describe("occupeeParLuiMeme", () => {
  it("réservation en cours née avant la réception : il tient l'entreprise", async () => {
    h.lignes = [ligne()];
    expect(await occupeeParLuiMeme(db, e)).toBe(true);
  });
  it("protection (confirmée) en cours : il tient l'entreprise", async () => {
    h.lignes = [ligne({ statut: "confirmee", protegeeJusquAt: new Date("2027-02-05T00:00:00Z") })];
    expect(await occupeeParLuiMeme(db, e)).toBe(true);
  });
  it("réservation échue (plus de 60 jours) : plus rien à tenir", async () => {
    h.lignes = [ligne({ recueAt: new Date("2026-03-01T00:00:00Z") })];
    res.map = new Map([["P1", { reserveeJusquAt: new Date("2026-04-30T00:00:00Z") }]]);
    expect(await occupeeParLuiMeme(db, e)).toBe(false);
  });
  it("présentation déclarée APRÈS la réception (pendant la garde, sans clic) : ne compte pas, le blocage reste", async () => {
    h.lignes = [ligne({ recueAt: new Date("2026-08-05T10:00:01Z") })];
    expect(await occupeeParLuiMeme(db, e)).toBe(false);
  });
  it("présentation d'un AUTRE apporteur ou d'une autre entreprise : ne compte pas", async () => {
    h.lignes = [ligne({ apporteurId: "APP2" }), ligne({ siren: "999999999" })];
    expect(await occupeeParLuiMeme(db, e)).toBe(false);
  });
  it("sans SIREN : l'empreinte d'e-mail du contact tient lieu d'entreprise", async () => {
    h.lignes = [ligne({ personneEmailHash: "EMP" })];
    expect(await occupeeParLuiMeme(db, { ...e, siren: null, empreinteEmail: "EMP" })).toBe(true);
    expect(await occupeeParLuiMeme(db, { ...e, siren: null, empreinteEmail: "AUTRE" })).toBe(false);
  });
  it("ni SIREN ni empreinte : faux, sans requête", async () => {
    expect(await occupeeParLuiMeme(db, { ...e, siren: null })).toBe(false);
    expect(h.where).toBeNull();
  });
});
