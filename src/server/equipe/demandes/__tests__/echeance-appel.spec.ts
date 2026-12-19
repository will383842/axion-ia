/**
 * @vitest-environment node
 *
 * Échéance du régime appel : cas à base simulée (frontière exacte, état inconnu, ligne sans limite, orpheline, refus
 * « occupée » tracé une seule fois). Le comportement sous vrai Postgres est dans tests/integration/apporteurs.
 */
import { describe, expect, it, vi } from "vitest";

import {
  ACTION_PRISE_EN_CHARGE_REFUSEE,
  ACTION_REPRISE,
  MOTIF_APPEL_ECHU,
  MOTIF_APPEL_SANS_OFFRE,
  passerEcheancesAppel,
  type DependancesEcheance,
} from "../echeance-appel";

const LIMITE = new Date("2026-12-08T10:00:00.000Z");
const CREE = new Date("2026-12-08T08:00:00.000Z");

function ligne(over: Record<string, unknown> = {}) {
  return {
    id: "d1",
    memberId: "m1",
    siren: "123456789",
    siret: null,
    appelEtat: "option",
    appelJusquAt: LIMITE,
    gardeJusquAt: null,
    promesseClientAt: CREE,
    creeAt: CREE,
    ...over,
  };
}

function monde(
  l: ReturnType<typeof ligne>,
  heure: Date,
  pec: DependancesEcheance["priseEnCharge"],
) {
  const updateMany = vi.fn(async (_a: unknown) => ({ count: 1 }));
  const evenements: { action: string; details: unknown }[] = [];
  const create = vi.fn(async ({ data }: { data: { action: string; details: unknown } }) => {
    evenements.push({ action: data.action, details: data.details });
    return {};
  });
  const tx = {
    $executeRaw: vi.fn(async () => 1),
    teamMemberDemande: { findUnique: vi.fn(async () => l), updateMany },
    teamMemberEvent: { create },
    priseEnChargeSociete: { findFirst: vi.fn(async () => null) },
  };
  const findMany = vi.fn(async () => [l]);
  const db = {
    teamMemberDemande: { findMany },
    teamMemberEvent: { create },
    $queryRaw: vi.fn(async () => []),
    $transaction: vi.fn(async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
  };
  const dep: DependancesEcheance = { heure: () => heure, priseEnCharge: pec };
  return { db, dep, updateMany, evenements, findMany };
}

const pecOk = vi.fn(async () => ({ ok: true }) as never);

async function jouer(l: ReturnType<typeof ligne>, heure: Date, pec = pecOk) {
  pec.mockClear();
  const m = monde(l, heure, pec as never);
  const r = await passerEcheancesAppel(heure, m.db as never, m.dep);
  return { ...m, r, pec };
}

describe("échéance d'appel : frontière exacte", () => {
  it("exactement à l'heure limite : reprise datée de la limite, prise en charge demandée", async () => {
    const { r, updateMany, pec } = await jouer(ligne(), LIMITE);
    expect(r.reprises).toBe(1);
    const arg = updateMany.mock.calls[0]![0] as { data: Record<string, unknown> };
    expect(arg.data).toMatchObject({ repriseAt: LIMITE, repriseMotif: MOTIF_APPEL_ECHU });
    expect(pec).toHaveBeenCalledTimes(1);
  });
  it("une milliseconde avant : rien n'est écrit", async () => {
    const { r, updateMany, pec } = await jouer(ligne(), new Date(LIMITE.getTime() - 1));
    expect(r.reprises).toBe(0);
    expect(updateMany).not.toHaveBeenCalled();
    expect(pec).not.toHaveBeenCalled();
  });
});

describe("échéance d'appel : lignes qu'on ne reprend pas", () => {
  it("un état d'appel inconnu n'est jamais repris", async () => {
    const { r, updateMany } = await jouer(ligne({ appelEtat: "inconnu_demain" }), LIMITE);
    expect(r.reprises + r.sansOffre).toBe(0);
    expect(updateMany).not.toHaveBeenCalled();
  });
  it("une option sans heure limite n'est jamais reprise", async () => {
    const { r, updateMany } = await jouer(ligne({ appelJusquAt: null }), LIMITE);
    expect(r.reprises + r.sansOffre).toBe(0);
    expect(updateMany).not.toHaveBeenCalled();
  });
  it("une offre sans option ni limite de garde mais datée de moins de 10 min n'est pas reprise", async () => {
    const maintenant = new Date(CREE.getTime() + 9 * 60_000);
    const { r, updateMany } = await jouer(
      ligne({ appelEtat: null, appelJusquAt: null, gardeJusquAt: null }),
      maintenant,
    );
    expect(r.sansOffre).toBe(0);
    expect(updateMany).not.toHaveBeenCalled();
  });
});

describe("échéance d'appel : orpheline (sans état ni limite)", () => {
  const orpheline = () => ligne({ appelEtat: null, appelJusquAt: null, gardeJusquAt: null });
  it("la requête vise les orphelines vieilles de 10 minutes", async () => {
    const maintenant = new Date(CREE.getTime() + 10 * 60_000);
    const { findMany } = await jouer(orpheline(), maintenant);
    const where = (findMany.mock.calls[0] as unknown as [{ where: { OR: unknown[] } }])[0].where;
    expect(where.OR).toContainEqual({
      appelEtat: null,
      gardeJusquAt: null,
      creeAt: { lte: CREE },
    });
  });
  it("à 10 minutes pile : reprise datée de sa création, motif sans offre, sans prise en charge", async () => {
    const maintenant = new Date(CREE.getTime() + 10 * 60_000);
    const { r, updateMany, pec, evenements } = await jouer(orpheline(), maintenant);
    expect(r.sansOffre).toBe(1);
    const arg = updateMany.mock.calls[0]![0] as {
      where: Record<string, unknown>;
      data: Record<string, unknown>;
    };
    expect(arg.data).toMatchObject({ repriseAt: CREE, repriseMotif: MOTIF_APPEL_SANS_OFFRE });
    expect(arg.where).toMatchObject({ appelEtat: null, gardeJusquAt: null, repriseAt: null });
    expect(pec).not.toHaveBeenCalled();
    expect(evenements.map((e) => e.action)).toEqual([ACTION_REPRISE]);
  });
  it("un second passage qui perd l'écriture conditionnelle ne compte ni ne trace rien", async () => {
    const maintenant = new Date(CREE.getTime() + 11 * 60_000);
    const m = monde(orpheline(), maintenant, pecOk as never);
    m.updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
    const a = await passerEcheancesAppel(maintenant, m.db as never, m.dep);
    const b = await passerEcheancesAppel(maintenant, m.db as never, m.dep);
    expect(a.sansOffre + b.sansOffre).toBe(1);
    expect(m.evenements.filter((e) => e.action === ACTION_REPRISE)).toHaveLength(1);
  });
});

describe("échéance d'appel : refus « occupée »", () => {
  it("la reprise reste, le refus est tracé UNE seule fois, aucune réparation ne le rejoue", async () => {
    const occupee = vi.fn(async () => ({ ok: false, motif: "occupee" }) as never);
    const { r, evenements, db } = await jouer(ligne(), LIMITE, occupee);
    expect(r.reprises).toBe(1);
    expect(r.repares).toBe(0);
    const refus = evenements.filter((e) => e.action === ACTION_PRISE_EN_CHARGE_REFUSEE);
    expect(refus).toHaveLength(1);
    expect(refus[0]!.details).toEqual({ demandeId: "d1", motif: "occupee" });
    expect(evenements.filter((e) => e.action === ACTION_REPRISE)).toHaveLength(1);
    // La réparation lit en SQL les lignes sans prise en charge ni refus : ici aucune, donc aucune transaction de plus.
    expect(db.$transaction).toHaveBeenCalledTimes(1);
  });
});
