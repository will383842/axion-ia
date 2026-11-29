// Lot L3A (risque de salariat) : « Annuler la réalisation » exige un MOTIF (3 à 500 caractères),
// et l'écriture du geste + sa trace forment une seule transaction. Sans motif, rien ne change ;
// si le journal échoue, le geste est annulé.
import { beforeEach, describe, expect, it, vi } from "vitest";

interface Ligne {
  id: string;
  statut: string;
  autofactureNumero: string | null;
  prestationRealiseeAt: Date | null;
  prestationRealiseePar: string | null;
}

const etat = vi.hoisted(() => ({
  ligne: null as Ligne | null,
  journal: [] as Array<Record<string, unknown>>,
  journalKo: false,
}));

vi.mock("@/lib/prisma", () => {
  const prisma = {
    commissionApporteur: {
      findUnique: vi.fn(async (a: { where: { id: string } }) =>
        etat.ligne && etat.ligne.id === a.where.id ? { ...etat.ligne } : null,
      ),
      updateMany: vi.fn(
        async (a: {
          where: {
            id: string;
            prestationRealiseeAt: Date;
            autofactureNumero: null;
            statut: { in: string[] };
          };
          data: Partial<Ligne>;
        }) => {
          const l = etat.ligne;
          if (
            !l ||
            l.id !== a.where.id ||
            l.autofactureNumero !== null ||
            !a.where.statut.in.includes(l.statut) ||
            !l.prestationRealiseeAt ||
            l.prestationRealiseeAt.getTime() !== a.where.prestationRealiseeAt.getTime()
          )
            return { count: 0 };
          Object.assign(l, a.data);
          return { count: 1 };
        },
      ),
    },
    activityLog: {
      create: vi.fn(async (a: { data: Record<string, unknown> }) => {
        if (etat.journalKo) throw new Error("journal indisponible");
        etat.journal.push(a.data);
        return {};
      }),
    },
    $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => {
      const avantLigne = etat.ligne ? { ...etat.ligne } : null;
      const avantJournal = etat.journal.length;
      try {
        return await cb(prisma);
      } catch (err) {
        // Comme PostgreSQL : tout ce que la transaction a écrit est annulé.
        etat.ligne = avantLigne;
        etat.journal.splice(avantJournal);
        throw err;
      }
    }),
  };
  return { prisma };
});

import { annulerRealisation } from "../realisation";

const REALISEE_LE = new Date("2026-10-01T12:00:00.000Z");

beforeEach(() => {
  etat.journal = [];
  etat.journalKo = false;
  etat.ligne = {
    id: "c1",
    statut: "due",
    autofactureNumero: null,
    prestationRealiseeAt: REALISEE_LE,
    prestationRealiseePar: "console",
  };
});

describe("annuler une réalisation — le motif est obligatoire", () => {
  it("sans motif : refus, rien n'est écrit (ni commission, ni journal)", async () => {
    const r = await annulerRealisation("c1", "   ", "admin-1");
    expect(r).toMatchObject({ ok: false });
    expect(etat.ligne!.prestationRealiseeAt).toEqual(REALISEE_LE);
    expect(etat.ligne!.prestationRealiseePar).toBe("console");
    expect(etat.journal).toEqual([]);
  });

  it("motif trop court : refus, rien ne change", async () => {
    const r = await annulerRealisation("c1", "ok", "admin-1");
    expect(r).toMatchObject({ ok: false });
    expect(etat.ligne!.prestationRealiseeAt).toEqual(REALISEE_LE);
    expect(etat.journal).toEqual([]);
  });

  it("avec motif : la réalisation est annulée et le journal PORTE le motif", async () => {
    const r = await annulerRealisation("c1", "  client a annulé  ", "admin-1");
    expect(r).toEqual({ ok: true });
    expect(etat.ligne).toMatchObject({
      prestationRealiseeAt: null,
      prestationRealiseePar: "annulee-console",
    });
    expect(etat.journal).toHaveLength(1);
    expect(etat.journal[0]).toMatchObject({
      adminUserId: "admin-1",
      action: "commission_apporteur.realisation_annulee",
      targetId: "c1",
      changes: {
        realiseeLe: REALISEE_LE.toISOString(),
        source: "console",
        motif: "client a annulé",
      },
    });
  });

  it("journal en échec : le geste est ANNULÉ (la réalisation reste en place)", async () => {
    etat.journalKo = true;
    const r = await annulerRealisation("c1", "client a annulé", "admin-1");
    expect(r).toMatchObject({ ok: false });
    expect(etat.ligne!.prestationRealiseeAt).toEqual(REALISEE_LE);
    expect(etat.ligne!.prestationRealiseePar).toBe("console");
    expect(etat.journal).toEqual([]);
  });
});
