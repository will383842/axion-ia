// Art. 3.5 : la Société ne prend pas en charge une entreprise déjà occupée (par un apporteur ou par
// elle-même). Ces tests utilisent le VRAI `perimetreOccupe` : sans le contrôle d'occupation de
// `prendreEnCharge`, ils rougissent.
import { beforeEach, describe, expect, it, vi } from "vitest";

import { creerFauxPrisesEnCharge, D, prise } from "./prise-en-charge-faux";

const etat = vi.hoisted(() => ({
  actives: [] as Array<Record<string, unknown>>,
  reservations: [] as Array<Record<string, unknown>>,
}));

vi.mock("server-only", () => ({}));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));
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
  },
}));

import { prendreEnCharge } from "../prise-en-charge-societe";

const MAINT = D("2026-11-20T10:00:00Z");

beforeEach(() => {
  etat.actives = [];
  etat.reservations = [];
});

/** Le faux client, avec les présentations d'apporteurs servies par `etat.actives`. */
function client(prises: Array<Record<string, unknown>> = []) {
  const { etat: e, db } = creerFauxPrisesEnCharge({ prises });
  const base = db as unknown as Record<string, unknown>;
  base.presentationEntreprise = {
    findMany: async (a: { where: { statut: unknown } }) =>
      (a.where.statut as { in?: string[] }).in ? etat.actives : [],
  };
  return { e, db: base as never };
}

describe("prendreEnCharge : entreprise déjà occupée", () => {
  it("🔴 un apporteur a une présentation réservée sur le périmètre : refus « occupee », aucune ligne", async () => {
    etat.actives = [
      {
        id: "p1",
        apporteurId: "APP1",
        statut: "reservee",
        contactEnvoyeAt: null,
        recueAt: D("2026-11-10T10:00:00Z"),
        protegeeJusquAt: null,
      },
    ];
    const { e, db } = client();
    const r = await prendreEnCharge("123456782", "12345678200017", "ADMIN", null, MAINT, db);
    expect(r).toEqual({ ok: false, motif: "occupee" });
    expect(e.prises).toHaveLength(0);
    expect(e.ordre).not.toContain("create");
  });

  it("🔴 la Société a déjà une prise en charge vivante sur le périmètre : refus « occupee », une seule ligne", async () => {
    const { e, db } = client([
      prise({
        id: "deja",
        enregistreeAt: D("2026-11-10T10:00:00Z"),
        reserveeJusquAt: D("2027-01-09T22:59:59.999Z"),
      }),
    ]);
    const r = await prendreEnCharge("123456782", "12345678200017", "ADMIN", null, MAINT, db);
    expect(r).toEqual({ ok: false, motif: "occupee" });
    expect(e.prises).toHaveLength(1);
  });

  it("entreprise libre : la prise en charge est créée (le contrôle ne bloque pas à tort)", async () => {
    const { e, db } = client();
    const r = await prendreEnCharge("123456782", "12345678200017", "ADMIN", null, MAINT, db);
    expect(r.ok).toBe(true);
    expect(e.prises).toHaveLength(1);
  });
});
