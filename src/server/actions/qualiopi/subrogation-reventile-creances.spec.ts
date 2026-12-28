/**
 * Lot A8c — cocher ou décocher la subrogation RECALCULE les créances du dossier.
 *
 * 🔴 Défaut constaté à l'audit : le dossier s'ouvre au choix du financement
 * OPCO, avec les créances de CE moment (subrogation pas encore cochée → une
 * créance « entreprise » du total). Cocher la subrogation ensuite ne touchait
 * à rien : la facture à l'OPCO était refusée (« ce dossier ne reconnaît pas ce
 * destinataire »), et en sens inverse une subrogation décochée laissait une
 * créance OPCO que plus aucune facture ne devait solder. Seules les
 * transitions `accord_recu` et `refuse` reventilaient.
 *
 * La reventilation est la VRAIE (`reventilerPayeurs`) : on lit ce qu'elle écrit.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/server/qualiopi/sessions/verrou-dossier-garde", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/qualiopi/sessions/verrou-dossier-garde")>()),
  assertDossierOuvert: async () => ({ ok: true, sessionId: null }),
}));

const SESSION_ID = "33333333-3333-4333-8333-333333333333";
const DOSSIER_ID = "44444444-4444-4444-8444-444444444444";

/** Facture de l'OPCO (1 000 €), et les avoirs posés dessus. */
const factureOpco = (statut: string, ...avoirsHt: number[]) => ({
  statut,
  montantHtCents: 100_000,
  avoirs: avoirsHt.map((ht) => ({ statut: "emise", montantHtCents: ht, gesteCommercial: false })),
});

const m = vi.hoisted(() => ({
  avant: { financementType: "opco", opcoSubrogation: false } as Record<string, unknown>,
  dossiers: [] as Array<{
    id: string;
    statut: string;
    subrogation: boolean;
    montantAccordeCents?: number | null;
    factures?: Array<ReturnType<typeof factureOpco>>;
    payeurs: Array<{ id: string; factureFormation?: ReturnType<typeof factureOpco> }>;
  }>,
  sessionUpdate: vi.fn(),
  dossierUpdate: vi.fn(),
  createMany: vi.fn(),
  deleteMany: vi.fn(),
  log: vi.fn(),
  regime: vi.fn(),
  opcoSubrogationEcrite: false,
}));

vi.mock("@/lib/prisma", () => {
  const prisma = {
    trainingSession: {
      findUnique: vi.fn(async () => m.avant),
      update: vi.fn(async (a: { data: { opcoSubrogation?: boolean } }) => {
        if (a.data.opcoSubrogation !== undefined) m.opcoSubrogationEcrite = a.data.opcoSubrogation;
        m.sessionUpdate(a);
        return { id: SESSION_ID };
      }),
    },
    dossierFinancement: {
      findMany: vi.fn(async () =>
        m.dossiers.map((d) => ({ montantAccordeCents: 100_000, factures: [], ...d })),
      ),
      update: vi.fn(async (a: unknown) => {
        m.dossierUpdate(a);
        return { id: DOSSIER_ID };
      }),
      // Lecture de `reventilerPayeurs` : la session telle qu'APRÈS l'écriture.
      findUnique: vi.fn(async () => ({
        montantDemandeCents: 150000,
        montantAccordeCents: 100000,
        trainingSession: {
          id: SESSION_ID,
          clientId: "c-1",
          montantHtCents: 150000,
          financementType: "opco",
          opcoSubrogation: m.opcoSubrogationEcrite,
          numeroDossierOpco: "ATL-1",
          priseEnChargeMontantCents: null,
          priseEnChargeUnite: null,
          priseEnChargePlafondFormationCents: null,
          priseEnChargePlafondAnnuelCents: null,
          nbParticipantsPrevus: 2,
          formation: { dureeHeures: 14 },
          edofVerifieAt: null,
          ftDispositif: null,
          client: { id: "c-1", raisonSociale: "Acme", opco: null, opcoIdentifie: "atlas" },
          enrollments: [],
        },
      })),
    },
    dossierPayeur: {
      findMany: vi.fn(async () => []),
      deleteMany: (a: unknown) => m.deleteMany(a),
      createMany: (a: unknown) => m.createMany(a),
    },
    $executeRaw: vi.fn(async () => 1),
    $transaction: vi.fn(async (travail: (tx: unknown) => unknown) => travail(prisma)),
  };
  return { prisma };
});

vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: vi.fn().mockResolvedValue({ userId: "admin-uuid", role: "super_admin" }),
  requireHabilitation: vi.fn().mockResolvedValue({ userId: "admin-uuid", role: "super_admin" }),
  logQualiopiActivity: m.log,
}));

vi.mock("@/server/qualiopi/financements/regime-paiement-session", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("@/server/qualiopi/financements/regime-paiement-session")
  >()),
  regimePaiementDeSession: m.regime,
}));

import { prisma } from "@/lib/prisma";
import { AVERTISSEMENT_PARTS_NON_RECALCULEES } from "@/server/qualiopi/financements/dossier-financement";
import { setFinancementSessionAction } from "@/server/actions/qualiopi/financements";

function payeursEcrits(): Array<{ payeurType: string; montantAttenduCents: number }> {
  const appel = m.createMany.mock.calls.at(-1);
  return appel
    ? (appel[0] as { data: Array<{ payeurType: string; montantAttenduCents: number }> }).data
    : [];
}

const ACTION_PARTS = "qualiopi.dossier_financement.parts_non_recalculees";
/** Les lignes de journal « parts non recalculées ». */
const journalParts = () =>
  m.log.mock.calls.map((c) => c[0] as { action: string }).filter((a) => a.action === ACTION_PARTS);
const alerte = (dossierIds: string[]) =>
  expect.objectContaining({
    targetType: "TrainingSession",
    targetId: SESSION_ID,
    changes: { sessionId: SESSION_ID, opcoSubrogation: true, partsAJour: false, dossierIds },
  });

describe("subrogation × créances du dossier", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    m.log.mockReset();
    m.avant = { financementType: "opco", opcoSubrogation: false };
    m.dossiers = [{ id: DOSSIER_ID, statut: "accord_recu", subrogation: false, payeurs: [] }];
    m.opcoSubrogationEcrite = false;
    m.regime.mockResolvedValue({
      regime: "subrogation_possible",
      motif: "test",
      source: "",
      dossierId: DOSSIER_ID,
      confirmeParAccord: false,
    });
  });

  it("🔴 cocher la subrogation → créance OPCO (part accordée) + reste à l'entreprise", async () => {
    const r = await setFinancementSessionAction({ sessionId: SESSION_ID, opcoSubrogation: true });
    expect("data" in r, JSON.stringify(r)).toBe(true);

    expect(payeursEcrits()).toEqual([
      expect.objectContaining({ payeurType: "opco_subroge", montantAttenduCents: 100000 }),
      expect.objectContaining({ payeurType: "entreprise", montantAttenduCents: 50000 }),
    ]);
    expect(journalParts()).toEqual([]);
    // Le dossier porte la même décision que la session (la relance la lit).
    expect(m.dossierUpdate).toHaveBeenCalledWith({
      where: { id: DOSSIER_ID },
      data: { subrogation: true },
    });
  });

  it("🔴 décocher la subrogation → une seule créance, du total, à l'entreprise", async () => {
    m.avant = { financementType: "opco", opcoSubrogation: true };
    m.dossiers = [{ id: DOSSIER_ID, statut: "accord_recu", subrogation: true, payeurs: [] }];
    m.opcoSubrogationEcrite = true;

    const r = await setFinancementSessionAction({ sessionId: SESSION_ID, opcoSubrogation: false });
    expect("data" in r, JSON.stringify(r)).toBe(true);

    expect(payeursEcrits()).toEqual([
      expect.objectContaining({ payeurType: "entreprise", montantAttenduCents: 150000 }),
    ]);
  });

  it("🔴 recalcul impossible → la décision reste enregistrée, l'écran dit de vérifier les parts", async () => {
    const journal = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.mocked(prisma.$transaction).mockRejectedValueOnce(new Error("verrou non obtenu"));
    const r = await setFinancementSessionAction({ sessionId: SESSION_ID, opcoSubrogation: true });
    expect(m.sessionUpdate).toHaveBeenCalled();
    expect(m.createMany).not.toHaveBeenCalled();
    expect((r as { data: { avertissement?: string } }).data.avertissement).toBe(
      AVERTISSEMENT_PARTS_NON_RECALCULEES,
    );
    expect(journalParts()).toEqual([alerte([DOSSIER_ID])]);
    journal.mockRestore();
  });

  it("🔴 lecture des dossiers en échec → même avertissement, la décision reste enregistrée", async () => {
    const journal = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.mocked(prisma.dossierFinancement.findMany).mockRejectedValueOnce(new Error("base absente"));
    const r = await setFinancementSessionAction({ sessionId: SESSION_ID, opcoSubrogation: true });
    expect(m.sessionUpdate).toHaveBeenCalled();
    expect((r as { data: { avertissement?: string } }).data.avertissement).toContain(
      AVERTISSEMENT_PARTS_NON_RECALCULEES,
    );
    expect(journalParts()).toEqual([alerte([])]);
    journal.mockRestore();
  });

  it("🔴 un dossier en échec est nommé au journal, l'autre suit quand même", async () => {
    const journal = vi.spyOn(console, "error").mockImplementation(() => undefined);
    m.dossiers.push({ id: "d-2", statut: "accord_recu", subrogation: false, payeurs: [] });
    m.dossierUpdate.mockImplementationOnce(() => {
      throw new Error("écriture refusée");
    });
    await setFinancementSessionAction({ sessionId: SESSION_ID, opcoSubrogation: true });
    expect(m.createMany).toHaveBeenCalledTimes(1);
    expect(journalParts()).toEqual([alerte([DOSSIER_ID])]);
    journal.mockRestore();
  });

  it("🔴 journal en échec : l'action aboutit et l'écran avertit toujours", async () => {
    const journal = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.mocked(prisma.$transaction).mockRejectedValueOnce(new Error("verrou non obtenu"));
    m.log.mockImplementation(async (a: { action: string }) => {
      if (a.action === ACTION_PARTS) throw new Error("journal absent");
    });
    const r = await setFinancementSessionAction({ sessionId: SESSION_ID, opcoSubrogation: true });
    expect(journalParts()).toHaveLength(1);
    expect(r).toEqual({
      data: { id: SESSION_ID, avertissement: AVERTISSEMENT_PARTS_NON_RECALCULEES },
    });
    journal.mockRestore();
  });

  it("subrogation inchangée → aucune reventilation", async () => {
    m.avant = { financementType: "opco", opcoSubrogation: true };
    m.opcoSubrogationEcrite = true;
    await setFinancementSessionAction({ sessionId: SESSION_ID, opcoSubrogation: true });
    expect(m.createMany).not.toHaveBeenCalled();
  });

  it("🔴 dossier `accord_recu` portant DÉJÀ une créance facturée → engagé, aucune créance recréée", async () => {
    m.dossiers = [
      { id: DOSSIER_ID, statut: "accord_recu", subrogation: false, payeurs: [{ id: "p-facture" }] },
    ];
    const r = await setFinancementSessionAction({ sessionId: SESSION_ID, opcoSubrogation: true });
    expect(m.createMany).not.toHaveBeenCalled();
    expect((r as { data: { avertissement?: string } }).data.avertissement).toContain(
      "déjà facturé",
    );
  });

  describe.each(["facture", "paiement_recu"])("dossier « %s », puis subrogation décochée", (s) => {
    const decocher = async (
      factures: Array<ReturnType<typeof factureOpco>>,
      p: { montantAccordeCents?: null; liee?: boolean } = {},
    ) => {
      m.avant = { financementType: "opco", opcoSubrogation: true };
      m.opcoSubrogationEcrite = true;
      const { liee = true, ...reste } = p;
      m.dossiers = [
        {
          id: DOSSIER_ID,
          statut: s,
          subrogation: true,
          factures,
          payeurs: liee ? factures.map((f, i) => ({ id: `p-${i}`, factureFormation: f })) : [],
          ...reste,
        },
      ];
      const r = await setFinancementSessionAction({
        sessionId: SESSION_ID,
        opcoSubrogation: false,
      });
      return (r as { data: { avertissement?: string } }).data.avertissement;
    };
    const rienEcrit = () => {
      expect(m.dossierUpdate).not.toHaveBeenCalled();
      expect(m.deleteMany).not.toHaveBeenCalled();
      expect(m.createMany).not.toHaveBeenCalled();
    };

    it.each([true, false])(
      "🔴 avoir total (part encore liée à sa facture : %s) → tout à l'entreprise, sans avertir",
      async (liee) => {
        expect(await decocher([factureOpco("emise", -40_000, -60_000)], { liee })).toBeUndefined();
        expect(payeursEcrits()).toEqual([
          expect.objectContaining({ payeurType: "entreprise", montantAttenduCents: 150_000 }),
        ]);
        expect(m.dossierUpdate).toHaveBeenCalledWith({
          where: { id: DOSSIER_ID },
          data: { subrogation: false },
        });
      },
    );

    it.each([
      ["facture vivante", factureOpco("emise")],
      ["facture payée, sans avoir", factureOpco("payee")],
      ["avoir partiel", factureOpco("emise", -40_000)],
    ])("%s → engagé, rien n'est écrit", async (_n, facture) => {
      expect(await decocher([facture])).toContain("déjà facturé");
      rienEcrit();
    });

    it("facture vivante rattachée au dossier sans part liée → engagé, rien n'est écrit", async () => {
      expect(await decocher([factureOpco("emise")], { liee: false })).toContain("déjà facturé");
      rienEcrit();
    });

    it("🔴 avoir total, montant accordé absent → rien n'est écrit, à vérifier", async () => {
      expect(await decocher([factureOpco("emise", -100_000)], { montantAccordeCents: null })).toBe(
        AVERTISSEMENT_PARTS_NON_RECALCULEES,
      );
      rienEcrit();
      expect(journalParts()).toHaveLength(1);
    });
  });

  it("dossier déjà facturé, facture inconnue → rien n'est recalculé, et l'écran le dit", async () => {
    m.dossiers = [{ id: DOSSIER_ID, statut: "facture", subrogation: false, payeurs: [] }];
    const r = await setFinancementSessionAction({ sessionId: SESSION_ID, opcoSubrogation: true });
    expect(m.createMany).not.toHaveBeenCalled();
    expect((r as { data: { avertissement?: string } }).data.avertissement).toContain(
      "déjà facturé",
    );
  });
});
