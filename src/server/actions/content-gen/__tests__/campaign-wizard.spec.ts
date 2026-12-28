/**
 * Lot C — createCampaignFromWizard : date de début, date de fin, retour sans erreur levée.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

const authMock = vi.fn();
const campaignCreateMock = vi.fn();
const campaignFindFirstMock = vi.fn();
const campaignFindUniqueMock = vi.fn();
const contexteMock = vi.fn();
const transactionMock = vi.fn();

vi.mock("@/lib/redis", () => ({ redis: { set: vi.fn() } }));
vi.mock("@/features/console-contenus/campagnes/lire-nouvelle", () => ({
  lireContexteNouvelle: async () => contexteMock(),
}));

vi.mock("@/auth", () => ({ auth: () => authMock() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    coverageCampaign: {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      create: (args: any) => campaignCreateMock(args),
      findUnique: (args: unknown) => campaignFindUniqueMock(args),
    },
    $transaction: (fn: (tx: unknown) => Promise<unknown>) => transactionMock(fn),
    activityLog: { create: vi.fn(async () => ({ id: "a1" })) },
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({ headers: vi.fn(async () => new Headers()) }));
vi.mock("@/server/content-gen/shared/activity-log", () => ({
  logActivity: vi.fn(async () => undefined),
}));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => ({
    allowed: true,
    count: 1,
    remaining: 59,
    resetAt: Date.now() + 60_000,
  })),
}));

import { createCampaignFromWizard } from "../campaign-wizard";

const JOUR = 24 * 60 * 60 * 1000;
const iso = (decalageMs: number): string => new Date(Date.now() + decalageMs).toISOString();

const BASE = {
  serviceSector: "audits",
  name: "Test campagne",
  dailyArticles: 5,
  targetPerCity: 50,
  villeScopeMode: "global_queue",
  customVilleSlugs: [],
  mixMode: "manual",
  contentTypeWeights: { blog_from_keywords: 100 },
  action: "launch",
};

beforeEach(() => {
  vi.clearAllMocks();
  authMock.mockResolvedValue({
    user: { id: "user-admin-1", email: "admin@axion-ia.com", role: "admin" },
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  campaignCreateMock.mockImplementation(async (args: any) => ({
    id: "campaign-new",
    status: args.data.status,
  }));
  campaignFindFirstMock.mockResolvedValue(null);
  campaignFindUniqueMock.mockResolvedValue({ id: "campaign-new", status: "running" });
  contexteMock.mockReturnValue({
    plafondGenerationJour: 1000,
    dejaUtiliseJour: 0,
    budgetJour: { valeur: 100_000, brideur: "test" },
  });
  transactionMock.mockImplementation(transactionSimulee);
});

async function transactionSimulee(fn: (tx: unknown) => Promise<unknown>): Promise<unknown> {
  return fn({
    $executeRaw: async () => 1,
    coverageCampaign: { findFirst: (a: unknown) => campaignFindFirstMock(a) },
  });
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function donnees(): Record<string, any> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (campaignCreateMock.mock.calls[0] as any[])[0].data;
}

describe("createCampaignFromWizard — lot C", () => {
  it("lancement à J+3 : scheduled, sans startedAt", async () => {
    const r = await createCampaignFromWizard({ ...BASE, startDate: iso(3 * JOUR) });
    expect(r).toEqual({ ok: true, campaignId: "campaign-new", status: "scheduled" });
    expect(donnees().status).toBe("scheduled");
    expect(donnees().startedAt).toBeUndefined();
  });

  it("estimatedCostUsd fourni : écrit sur la campagne ; absent : rien n'est écrit", async () => {
    await createCampaignFromWizard({ ...BASE, estimatedCostUsd: 30 });
    expect(donnees().estimatedCostUsd).toBe(30);
    campaignCreateMock.mockClear();
    await createCampaignFromWizard({ ...BASE });
    expect(donnees()).not.toHaveProperty("estimatedCostUsd");
  });

  it("lancement sans date : running avec startedAt (non-régression)", async () => {
    const r = await createCampaignFromWizard({ ...BASE });
    expect(r).toEqual({ ok: true, campaignId: "campaign-new", status: "running" });
    expect(donnees().startedAt).toBeInstanceOf(Date);
  });

  it("lancement avec une date passée : départ immédiat", async () => {
    await createCampaignFromWizard({ ...BASE, startDate: iso(-2 * JOUR) });
    expect(donnees().status).toBe("running");
  });

  it("brouillon à date future : reste brouillon", async () => {
    const r = await createCampaignFromWizard({
      ...BASE,
      action: "draft",
      startDate: iso(3 * JOUR),
    });
    expect(r).toMatchObject({ ok: true, status: "draft" });
  });

  it("date de fin avant le début : message renvoyé, aucune création", async () => {
    const r = await createCampaignFromWizard({
      ...BASE,
      startDate: iso(5 * JOUR),
      endDate: iso(2 * JOUR),
    });
    expect(r).toEqual({ ok: false, message: "La date de fin doit être après la date de début." });
    expect(campaignCreateMock).not.toHaveBeenCalled();
  });

  it("date de fin déjà passée : message renvoyé, aucune création", async () => {
    const r = await createCampaignFromWizard({ ...BASE, endDate: iso(-JOUR) });
    expect(r).toEqual({ ok: false, message: "La date de fin est déjà passée." });
    expect(campaignCreateMock).not.toHaveBeenCalled();
  });

  it("types purement locaux sans ville : refus renvoyé, aucune création", async () => {
    const r = await createCampaignFromWizard({
      ...BASE,
      contentTypeWeights: { case_study_local: 50, faq_geo: 50 },
      mixMode: "percentage",
    });
    expect(r).toMatchObject({ ok: false });
    expect(campaignCreateMock).not.toHaveBeenCalled();
  });

  it("types purement locaux, villes saisies puis périmètre « aucune ville » : refus", async () => {
    const r = await createCampaignFromWizard({
      ...BASE,
      villeScopeMode: "global_queue",
      customVilleSlugs: ["lyon"],
      contentTypeWeights: { case_study_local: 50, faq_geo: 50 },
      mixMode: "percentage",
    });
    expect(r).toMatchObject({ ok: false });
    expect(campaignCreateMock).not.toHaveBeenCalled();
  });

  it("types purement locaux avec une ville choisie : accepté", async () => {
    const r = await createCampaignFromWizard({
      ...BASE,
      villeScopeMode: "custom_subset",
      customVilleSlugs: ["lyon"],
      contentTypeWeights: { case_study_local: 50, faq_geo: 50 },
      mixMode: "percentage",
    });
    expect(r).toMatchObject({ ok: true });
  });

  it("mix mêlant local et non-local sans ville : accepté (non purement local)", async () => {
    const r = await createCampaignFromWizard({
      ...BASE,
      contentTypeWeights: { case_study_local: 50, blog_from_keywords: 50 },
      mixMode: "percentage",
    });
    expect(r).toMatchObject({ ok: true });
  });
});

describe("createCampaignFromWizard — cible totale (F159)", () => {
  it("avec totalTargetCount : la valeur est écrite telle quelle", async () => {
    await createCampaignFromWizard({ ...BASE, action: "draft", totalTargetCount: 20 });
    expect(donnees().totalTargetCount).toBe(20);
  });

  it("sans totalTargetCount : dailyArticles × 30 (rétrocompatible)", async () => {
    await createCampaignFromWizard({ ...BASE, action: "draft" });
    expect(donnees().totalTargetCount).toBe(150);
  });

  it("totalTargetCount hors bornes : refusé", async () => {
    await expect(
      createCampaignFromWizard({ ...BASE, action: "draft", totalTargetCount: 0 }),
    ).rejects.toThrow();
    await expect(
      createCampaignFromWizard({ ...BASE, action: "draft", totalTargetCount: 10_001 }),
    ).rejects.toThrow();
    expect(campaignCreateMock).not.toHaveBeenCalled();
  });
});

describe("createCampaignFromWizard — contrôle au lancement", () => {
  it("budget dépassé : la confirmation est demandée, puis acceptée avec la case", async () => {
    contexteMock.mockReturnValue({
      plafondGenerationJour: 1000,
      dejaUtiliseJour: 0,
      budgetJour: { valeur: 2, brideur: "test" },
    });
    const r = await createCampaignFromWizard({ ...BASE });
    if (r.ok || !r.confirmation) throw new Error("confirmation attendue");
    expect(r.message).toContain("Je confirme cette dépense");
    expect(campaignCreateMock).not.toHaveBeenCalled();
    const montants = r.confirmation.montants;

    const sansCase = await createCampaignFromWizard({
      ...BASE,
      confirmationDepense: { confirmee: false, montants },
    });
    expect(sansCase.ok).toBe(false);
    const perimes = await createCampaignFromWizard({
      ...BASE,
      confirmationDepense: { confirmee: true, montants: "1|2|3|4" },
    });
    expect(perimes.ok ? "" : perimes.message).toContain("Les chiffres ont changé");
    expect(campaignCreateMock).not.toHaveBeenCalled();

    const fait = await createCampaignFromWizard({
      ...BASE,
      confirmationDepense: { confirmee: true, montants },
    });
    expect(fait.ok).toBe(true);
    expect(campaignCreateMock).toHaveBeenCalledTimes(1);
    const { logActivity } = await import("@/server/content-gen/shared/activity-log");
    expect(logActivity).toHaveBeenCalledWith(
      expect.objectContaining({
        changes: expect.objectContaining({
          confirmationDepense: expect.objectContaining({ resteJourUsd: 2 }),
        }),
      }),
    );
  });

  it("total plus élevé que celui affiché, avertissement disparu : redemandé", async () => {
    contexteMock.mockReturnValue({
      plafondGenerationJour: 1000,
      dejaUtiliseJour: 0,
      budgetJour: { valeur: 2, brideur: "test" },
    });
    const vu = await createCampaignFromWizard({ ...BASE });
    if (vu.ok || !vu.confirmation) throw new Error("confirmation attendue");
    // Le coût par contenu double ET le budget est relevé : plus aucun avertissement.
    contexteMock.mockReturnValue({
      plafondGenerationJour: 1000,
      dejaUtiliseJour: 0,
      budgetJour: { valeur: 100_000, brideur: "test" },
      coutMaxParContenuUsd: 6,
    });
    const r = await createCampaignFromWizard({
      ...BASE,
      confirmationDepense: { confirmee: true, montants: vu.confirmation.montants },
    });
    if (r.ok || !r.confirmation) throw new Error("nouvelle confirmation attendue");
    expect(r.message).toContain("Les chiffres ont changé");
    expect(r.confirmation.phrases).toContain("Montant maximal : 900 $.");
    expect(campaignCreateMock).not.toHaveBeenCalled();

    const sansCase = await createCampaignFromWizard({
      ...BASE,
      confirmationDepense: { confirmee: false, montants: r.confirmation.montants },
    });
    expect(sansCase.ok).toBe(false);
    const fait = await createCampaignFromWizard({
      ...BASE,
      confirmationDepense: { confirmee: true, montants: r.confirmation.montants },
    });
    expect(fait.ok).toBe(true);
    expect(campaignCreateMock).toHaveBeenCalledTimes(1);
  });

  it("brouillon : aucun verrou", async () => {
    await createCampaignFromWizard({ ...BASE, action: "draft" });
    expect(transactionMock).not.toHaveBeenCalled();
    expect(campaignCreateMock).toHaveBeenCalledTimes(1);
  });

  it("doublon récent : aucune seconde campagne", async () => {
    campaignFindFirstMock.mockResolvedValue({ id: "deja" });
    const r = await createCampaignFromWizard({ ...BASE });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toContain("vient d'être créée");
    expect(campaignCreateMock).not.toHaveBeenCalled();
  });

  it("transaction qui expire après la création, puis second envoi : une seule campagne", async () => {
    const { logActivity } = await import("@/server/content-gen/shared/activity-log");
    let creee = false;
    campaignFindFirstMock.mockImplementation(async () => (creee ? { id: "campaign-new" } : null));
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    campaignCreateMock.mockImplementation(async (args: any) => {
      creee = true;
      return { id: "campaign-new", status: args.data.status };
    });
    transactionMock.mockImplementationOnce(async (fn: (tx: unknown) => Promise<unknown>) => {
      await transactionSimulee(fn);
      throw new Error("Transaction already closed");
    });
    expect(await createCampaignFromWizard({ ...BASE })).toEqual({
      ok: true,
      campaignId: "campaign-new",
      status: "running",
    });
    expect((await createCampaignFromWizard({ ...BASE })).ok).toBe(false);
    expect(campaignCreateMock).toHaveBeenCalledTimes(1);
    expect(logActivity).toHaveBeenCalledTimes(1);
  });
});

describe("createCampaignFromWizard — liste de titres (Journée IA)", () => {
  const AVEC_TITRES = {
    ...BASE,
    action: "draft",
    mixMode: "percentage",
    contentTypeWeights: { blog_from_title: 100 },
    totalTargetCount: 2,
    listeTitres: { offre: "Journée IA", titres: ["Premier titre", "Second titre"] },
  };
  const upsert = vi.fn();
  const ecritureAtomique = async (fn: (tx: unknown) => Promise<unknown>) =>
    fn({
      coverageCampaign: { create: (a: unknown) => campaignCreateMock(a) },
      contentGenConfig: { upsert: (a: unknown) => upsert(a) },
    });

  beforeEach(() => {
    upsert.mockReset();
    transactionMock.mockImplementation(ecritureAtomique);
  });

  it("brouillon : campagne et liste écrites dans la MÊME transaction", async () => {
    await createCampaignFromWizard(AVEC_TITRES);
    expect(transactionMock).toHaveBeenCalledTimes(1);
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({ where: { key: "campagne_titres:campaign-new" } }),
    );
  });

  it("liste non écrite : l'action échoue (la transaction annule la campagne)", async () => {
    upsert.mockRejectedValue(new Error("base"));
    await expect(createCampaignFromWizard(AVEC_TITRES)).rejects.toThrow("base");
  });

  it("liste de titres avec « lancer » : refusée par la validation, rien n'est créé", async () => {
    // Base simulée complète : seul le refus de la liste peut arrêter la demande.
    transactionMock.mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        $executeRaw: async () => 1,
        coverageCampaign: {
          findFirst: async () => null,
          create: (a: unknown) => campaignCreateMock(a),
        },
        contentGenConfig: { upsert: (a: unknown) => upsert(a) },
      }),
    );
    await expect(createCampaignFromWizard({ ...AVEC_TITRES, action: "launch" })).rejects.toThrow(
      /une liste de titres exige un brouillon/,
    );
    expect(campaignCreateMock).not.toHaveBeenCalled();
  });

  it.each([
    ["lancement direct", { action: "launch" }],
    ["total différent", { totalTargetCount: 3 }],
    ["autre type", { contentTypeWeights: { blog_from_keywords: 100 } }],
    ["sans limite", { durationMode: "unlimited" }],
  ])("refus : %s", async (_n, extra) => {
    await expect(createCampaignFromWizard({ ...AVEC_TITRES, ...extra })).rejects.toThrow();
    expect(campaignCreateMock).not.toHaveBeenCalled();
  });
});
