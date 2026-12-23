/** AU14 : le rang suivant n'est prévenu qu'après une NOUVELLE fin d'occupation (art. 3.5). */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { avoirEuUneFinDOccupationDepuisLEcartement as regle } from "../file-attente-rang-suivant";

const LE = new Date("2026-11-10T00:00:00.000Z");
const ligne = (siret: string | null = null) => ({
  siren: "123456789",
  siret,
  recueAt: new Date("2026-11-01T00:00:00.000Z"),
});
const base = (o: {
  ecartes?: unknown[];
  occupations?: unknown[];
  prises?: () => Promise<unknown[]>;
}) => ({
  declarationEnAttente: { findMany: vi.fn(async () => o.ecartes ?? []) },
  presentationEntreprise: { findMany: vi.fn(async () => o.occupations ?? []) },
  ...(o.prises ? { priseEnChargeSociete: { findMany: vi.fn(o.prises) } } : {}),
});
type Db = Parameters<typeof regle>[0];
const jouer = (db: ReturnType<typeof base>, siret: string | null = null) =>
  regle(db as unknown as Db, ligne(siret));
const ecartes = [{ clotureeAt: LE }];

describe("rang suivant de la file d'attente", () => {
  it("aucun rang écarté avant lui : prévenu, sans autre lecture", async () => {
    const db = base({});
    expect(await jouer(db)).toBe(true);
    expect(db.presentationEntreprise.findMany).not.toHaveBeenCalled();
  });

  it("rang écarté, rien depuis : il attend", async () => {
    expect(await jouer(base({ ecartes, prises: async () => [] }))).toBe(false);
  });

  it("nouvelle présentation depuis l'écartement : prévenu", async () => {
    expect(await jouer(base({ ecartes, occupations: [{ id: "p" }] }))).toBe(true);
  });

  it("nouvelle prise en charge par la Société : prévenu", async () => {
    expect(await jouer(base({ ecartes, prises: async () => [{ id: "s" }] }))).toBe(true);
  });

  it("table des prises en charge absente (P2021) : il attend, sans erreur", async () => {
    const prises = async () => {
      throw Object.assign(new Error("absente"), { code: "P2021" });
    };
    expect(await jouer(base({ ecartes, prises }))).toBe(false);
  });

  it("une vraie panne remonte : jamais lue comme « personne »", async () => {
    const prises = async () => {
      throw new Error("base en panne");
    };
    await expect(jouer(base({ ecartes, prises }))).rejects.toThrow("base en panne");
  });

  it("ligne sur tout le SIREN : les écarts de TOUS les établissements sont lus", async () => {
    const siren = base({});
    await jouer(siren);
    const where = (db: typeof siren) =>
      (db.declarationEnAttente.findMany.mock.calls as unknown as [{ where: object }][])[0]![0]
        .where;
    expect(where(siren)).not.toHaveProperty("cleFile");
    const siret = base({});
    await jouer(siret, "12345678900011");
    expect(where(siret)).toMatchObject({ cleFile: { in: ["12345678900011", "123456789"] } });
  });
});
