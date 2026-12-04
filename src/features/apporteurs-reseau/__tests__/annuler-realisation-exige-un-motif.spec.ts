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
            prestationRealiseeAt: Date | null;
            autofactureNumero?: null;
            statut: { in: string[] };
          };
          data: Partial<Ligne>;
        }) => {
          const l = etat.ligne;
          if (!l || l.id !== a.where.id || !a.where.statut.in.includes(l.statut)) {
            return { count: 0 };
          }
          const attendu = a.where.prestationRealiseeAt;
          if (attendu === null) {
            // « Marquer la prestation réalisée » : seulement si elle ne l'est pas déjà.
            if (l.prestationRealiseeAt !== null) return { count: 0 };
          } else {
            // « Annuler » : la réalisation doit être exactement celle lue, et pas encore facturée.
            if (
              !l.prestationRealiseeAt ||
              l.prestationRealiseeAt.getTime() !== attendu.getTime() ||
              l.autofactureNumero !== null
            ) {
              return { count: 0 };
            }
          }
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

import { annulerRealisation, marquerPrestationRealisee } from "../realisation";

const REALISEE_LE = new Date("2026-10-01T12:00:00.000Z");
const MAINT = new Date("2026-11-29T09:00:00.000Z");
const MESSAGE_MOTIF = "Indiquez le motif de l'annulation (3 à 500 caractères).";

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
    expect(r).toEqual({ ok: false, message: MESSAGE_MOTIF });
    expect(etat.ligne!.prestationRealiseeAt).toEqual(REALISEE_LE);
    expect(etat.ligne!.prestationRealiseePar).toBe("console");
    expect(etat.journal).toEqual([]);
  });

  it("motif trop court : refus avec le message exact, rien ne change", async () => {
    const r = await annulerRealisation("c1", "ok", "admin-1");
    expect(r).toEqual({ ok: false, message: MESSAGE_MOTIF });
    expect(etat.ligne!.prestationRealiseeAt).toEqual(REALISEE_LE);
    expect(etat.journal).toEqual([]);
  });

  it("motif de 500 caractères : accepté (borne haute incluse)", async () => {
    const motif = "a".repeat(500);
    const r = await annulerRealisation("c1", motif, "admin-1");
    expect(r).toEqual({ ok: true });
    expect(etat.ligne).toMatchObject({
      prestationRealiseeAt: null,
      prestationRealiseePar: "annulee-console",
    });
    expect(etat.journal).toHaveLength(1);
    expect(etat.journal[0]).toMatchObject({ changes: { motif } });
  });

  it("motif de 501 caractères : refusé, message exact, rien ne change", async () => {
    const r = await annulerRealisation("c1", "a".repeat(501), "admin-1");
    expect(r).toEqual({ ok: false, message: MESSAGE_MOTIF });
    expect(etat.ligne!.prestationRealiseeAt).toEqual(REALISEE_LE);
    expect(etat.ligne!.prestationRealiseePar).toBe("console");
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

describe("marquer une prestation réalisée — la trace et le geste sont un seul fait", () => {
  it("journal en échec : RETOUR ARRIÈRE, la prestation n'est pas marquée", async () => {
    etat.ligne = {
      id: "c1",
      statut: "due",
      autofactureNumero: null,
      prestationRealiseeAt: null,
      prestationRealiseePar: null,
    };
    etat.journalKo = true;
    const r = await marquerPrestationRealisee(
      "c1",
      new Date("2026-11-20T12:00:00.000Z"),
      MAINT,
      "admin-1",
    );
    expect(r).toMatchObject({ ok: false });
    expect(etat.ligne!.prestationRealiseeAt).toBeNull();
    expect(etat.ligne!.prestationRealiseePar).toBeNull();
    expect(etat.journal).toEqual([]);
  });
});
