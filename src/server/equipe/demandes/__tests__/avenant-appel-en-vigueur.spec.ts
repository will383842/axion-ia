/**
 * `avenantAppelEnVigueur` : vrai SEULEMENT si une ligne `option-appel-v1` est acceptée, notifiée STRICTEMENT avant la
 * date, et pas finie à cette date. Lit par le client reçu (transaction). Toute erreur : faux.
 */
import { describe, expect, it, vi } from "vitest";

import { avenantAppelEnVigueur } from "../garde";

const ID = "11111111-1111-4111-8111-111111111111";
const ACCEPTE = new Date("2026-12-01T09:00:00Z");
const NOTIFIE = new Date("2026-12-01T09:05:00Z");

type Ligne = {
  id: string;
  statut: string;
  preuve: unknown;
  retireAt: Date | null;
  accepteAt?: Date;
  version?: string;
};

/** Doublure qui APPLIQUE le filtre reçu (version, statut, accepteAt < date) comme Postgres. */
function db(lignes: Ligne[], opts: { resilieAt?: Date | null; journal?: Date | null } = {}) {
  const findMany = vi.fn(async (q: { where: Record<string, unknown> }) => {
    const w = q.where as {
      apporteurId: string;
      version?: string;
      statut: { in: string[] };
      accepteAt: { lt: Date };
    };
    return lignes
      .map((l) => ({ version: "option-appel-v1", accepteAt: ACCEPTE, ...l }))
      .filter(
        (l) =>
          (w.version === undefined || l.version === w.version) &&
          w.statut.in.includes(l.statut) &&
          l.accepteAt.getTime() < w.accepteAt.lt.getTime(),
      );
  });
  return {
    findMany,
    client: {
      apporteurReseau: {
        findUnique: vi.fn(async () => ({ resilieAt: opts.resilieAt ?? null })),
      },
      apporteurAvenant: {},
      siteSetting: {},
      teamPageAvenant: { findMany },
      emailLog: {
        findFirst: vi.fn(async () => (opts.journal ? { sentAt: opts.journal } : null)),
      },
    } as never,
  };
}

const notifiee = (iso = NOTIFIE.toISOString()) => ({ notifieAt: iso });

describe("avenantAppelEnVigueur", () => {
  it("avant la notification : faux ; à l'instant exact : faux ; après : vrai", async () => {
    const d = db([{ id: "l1", statut: "accepte", preuve: notifiee(), retireAt: null }]);
    expect(await avenantAppelEnVigueur(ID, new Date(NOTIFIE.getTime() - 1), d.client)).toBe(false);
    expect(await avenantAppelEnVigueur(ID, NOTIFIE, d.client)).toBe(false);
    expect(await avenantAppelEnVigueur(ID, new Date(NOTIFIE.getTime() + 1), d.client)).toBe(true);
  });

  it("acceptée mais jamais notifiée (aucun envoi réussi au journal) : faux", async () => {
    const d = db([{ id: "l1", statut: "accepte", preuve: {}, retireAt: null }]);
    expect(await avenantAppelEnVigueur(ID, new Date("2027-01-01"), d.client)).toBe(false);
  });

  it("sans date dans la preuve, le premier envoi réussi du journal date l'effet", async () => {
    const d = db([{ id: "l1", statut: "accepte", preuve: {}, retireAt: null }], {
      journal: NOTIFIE,
    });
    expect(await avenantAppelEnVigueur(ID, NOTIFIE, d.client)).toBe(false);
    expect(await avenantAppelEnVigueur(ID, new Date(NOTIFIE.getTime() + 1), d.client)).toBe(true);
  });

  it("filtre la version : une ligne demandes-page-v1 acceptée n'active JAMAIS l'option d'appel", async () => {
    const d = db([
      {
        id: "v1",
        statut: "accepte",
        preuve: notifiee(),
        retireAt: null,
        version: "demandes-page-v1",
      },
    ]);
    expect(await avenantAppelEnVigueur(ID, new Date("2027-01-01"), d.client)).toBe(false);
    expect(d.findMany.mock.calls[0]![0].where).toMatchObject({ version: "option-appel-v1" });
  });

  it("fin enregistrée : vrai avant la date de fin, faux à partir d'elle (le passé ne bouge pas)", async () => {
    const fin = new Date("2026-12-15T00:00:00Z");
    const d = db([{ id: "l1", statut: "retire", preuve: notifiee(), retireAt: fin }]);
    expect(await avenantAppelEnVigueur(ID, new Date("2026-12-10"), d.client)).toBe(true);
    expect(await avenantAppelEnVigueur(ID, fin, d.client)).toBe(false);
    expect(await avenantAppelEnVigueur(ID, new Date("2026-12-20"), d.client)).toBe(false);
  });

  it("contrat terminé (resilie_at passé) : faux ; préavis en cours (fin future) : vrai", async () => {
    const lignes = [{ id: "l1", statut: "accepte", preuve: notifiee(), retireAt: null }];
    const date = new Date("2026-12-10");
    expect(
      await avenantAppelEnVigueur(
        ID,
        date,
        db(lignes, { resilieAt: new Date("2026-12-31") }).client,
      ),
    ).toBe(true);
    expect(
      await avenantAppelEnVigueur(
        ID,
        date,
        db(lignes, { resilieAt: new Date("2026-12-05") }).client,
      ),
    ).toBe(false);
  });

  it("toute erreur de lecture, un délégué absent ou une date invalide : faux", async () => {
    const casse = {
      apporteurReseau: { findUnique: vi.fn() },
      apporteurAvenant: {},
      siteSetting: {},
      teamPageAvenant: {
        findMany: vi.fn(async () => {
          throw new Error("P2021");
        }),
      },
    } as never;
    expect(await avenantAppelEnVigueur(ID, new Date(), casse)).toBe(false);
    const sansDelegue = {
      apporteurReseau: { findUnique: vi.fn() },
      apporteurAvenant: {},
      siteSetting: {},
    } as never;
    expect(await avenantAppelEnVigueur(ID, new Date(), sansDelegue)).toBe(false);
    const d = db([{ id: "l1", statut: "accepte", preuve: notifiee(), retireAt: null }]);
    expect(await avenantAppelEnVigueur(ID, new Date("pas une date"), d.client)).toBe(false);
  });

  it("lit par le client reçu (transaction), jamais par le client global", async () => {
    const d = db([{ id: "l1", statut: "accepte", preuve: notifiee(), retireAt: null }]);
    await avenantAppelEnVigueur(ID, new Date("2027-01-01"), d.client);
    expect(d.findMany).toHaveBeenCalledTimes(1);
  });
});
