/**
 * « Ajouter des articles » augmente la dépense : montants montrés, case cochée, comparaison sous le
 * verrou du lancement, campagne archivée ou annulée refusée, double clic = un seul ajout.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const authMock = vi.fn();
const contexteMock = vi.fn();
const journal = vi.fn();
const ecritures = vi.fn();
const verrouPris = vi.fn();
const lectures = vi.fn();

interface Campagne {
  status: string;
  dailyArticles: number;
  totalTargetCount: number;
  generatedCount: number;
  durationMode: string;
  archivedAt: Date | null;
  endDate?: Date | null;
  cityProcessingMode?: string;
  contentTypeWeights?: Record<string, number>;
}
let campagne: Campagne | null;
let verrou: Promise<void> = Promise.resolve();

// Déclaration (remontée) : la fabrique de `vi.mock` l'appelle avant le corps du fichier.
function db() {
  return {
    coverageCampaign: {
      findUnique: async () => {
        lectures();
        return campagne ? { ...campagne } : null;
      },
      updateMany: async (a: {
        where: { totalTargetCount?: number };
        data: { totalTargetCount: { increment: number } };
      }) => {
        ecritures(a);
        if (!campagne || a.where.totalTargetCount !== campagne.totalTargetCount)
          return { count: 0 };
        campagne.totalTargetCount += a.data.totalTargetCount.increment;
        return { count: 1 };
      },
    },
    contentGenJob: { count: async () => 0 },
    // La liste de titres d'une campagne à titres (seule lue quand les poids le désignent).
    contentGenConfig: {
      findUnique: async () => ({ value: { version: 1, offre: null, titres: ["Un titre"] } }),
    },
  };
}

vi.mock("@/auth", () => ({ auth: () => authMock() }));
vi.mock("@/features/console-contenus/campagnes/lire-nouvelle", () => ({
  lireContexteNouvelle: async () => contexteMock(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    ...db(),
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) => {
      const precedent = verrou;
      let liberer: () => void = () => undefined;
      verrou = new Promise<void>((r) => {
        liberer = r;
      });
      await precedent;
      try {
        return await fn({
          ...db(),
          $executeRaw: async (s: TemplateStringsArray) => verrouPris(s.join("?")),
        });
      } finally {
        liberer();
      }
    },
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/content-gen/shared/activity-log", () => ({
  logActivity: (...a: unknown[]) => journal(...a),
}));

import { incrementCampaignTarget } from "../coverage";
import { lireAjout } from "@/server/content-gen/campaigns/ajout";
import { prisma } from "@/lib/prisma";

const contexte = (budget = 100_000) => ({
  plafondGenerationJour: 1000,
  dejaUtiliseJour: 0,
  budgetJour: { valeur: budget, brideur: "test" },
});

async function plan(nombre: number) {
  const p = await lireAjout(prisma as never, "c1", nombre, new Date());
  if (!p.ok) throw new Error(p.message);
  return p;
}
const coche = async (nombre: number) => ({
  confirmee: true,
  montants: (await plan(nombre)).avertissement.montants,
});

beforeEach(() => {
  vi.clearAllMocks();
  verrou = Promise.resolve();
  authMock.mockResolvedValue({ user: { id: "u1", email: "a@x.test", role: "admin" } });
  contexteMock.mockImplementation(() => contexte());
  campagne = {
    status: "running",
    dailyArticles: 3,
    totalTargetCount: 100,
    generatedCount: 40,
    durationMode: "fixed",
    archivedAt: null,
  };
});

describe("lireAjout : ce qui est montré", () => {
  it("nombre ajouté, coût estimé et maximal de l'ajout, sans alerte si le budget suffit", async () => {
    const p = await plan(50);
    const texte = p.avertissement.phrases.join("\n");
    expect(texte).toContain("Articles ajoutés : 50 (la campagne passe de 100 à 150).");
    expect(texte).toContain("Coût estimé de l'ajout : 75 $.");
    expect(texte).toContain("Coût maximal de l'ajout : 150 $.");
    expect(texte).not.toContain("Budget restant");
    expect(p.depassement).toBe(false);
  });

  it("budget dépassé : l'avertissement porte sur tout ce qui reste à écrire", async () => {
    contexteMock.mockImplementation(() => contexte(200));
    const p = await plan(50);
    const texte = p.avertissement.phrases.join("\n");
    // 100 - 40 + 50 = 110 articles à 3 $ au plus.
    expect(texte).toContain("Montant maximal : 330 $.");
    expect(texte).toContain("Budget restant aujourd'hui : 200 $.");
    expect(p.depassement).toBe(true);
  });
});

describe("campagne que l'ajout ne ferait pas produire", () => {
  it.each([
    ["date de fin passée", { endDate: new Date("2026-01-10T00:00:00Z") }, "repoussez-la"],
    ["rythme à zéro", { dailyArticles: 0 }, "fixez son rythme"],
  ])("%s : le geste demandé se fait avant d'ajouter", async (_cas, reglage, geste) => {
    Object.assign(campagne!, reglage);
    const p = await lireAjout(prisma as never, "c1", 10, new Date("2026-12-29T10:00:00Z"));
    expect(p.ok ? "" : p.message).toContain(`${geste} avant d'ajouter des articles.`);
  });
});

// L'action refuse déjà une campagne à titres ; ici, la fiche ne doit pas montrer de coût avant.
describe("campagne à liste de titres", () => {
  it("aucun montant montré pour un ajout impossible", async () => {
    campagne!.contentTypeWeights = { blog_from_title: 100 };
    const p = await lireAjout(prisma as never, "c1", 10, new Date());
    expect(p.ok ? "" : p.message).toContain("liste de titres");
  });
});

describe("incrementCampaignTarget", () => {
  it("sans la case : rien n'est ajouté, même si le budget suffit", async () => {
    const r = await incrementCampaignTarget("c1", 50);
    expect(r).toMatchObject({ ok: false });
    expect(r.ok ? "" : r.message).toContain("Je confirme cette dépense");
    const sansCase = await incrementCampaignTarget("c1", 50, {
      ...(await coche(50)),
      confirmee: false,
    });
    expect(sansCase.ok).toBe(false);
    expect(ecritures).not.toHaveBeenCalled();
    expect(campagne!.totalTargetCount).toBe(100);
  });

  it("case cochée : ajouté sous le verrou du lancement, montants au journal", async () => {
    const r = await incrementCampaignTarget("c1", 50, await coche(50));
    expect(r.ok).toBe(true);
    expect(campagne!.totalTargetCount).toBe(150);
    expect(verrouPris).toHaveBeenCalledWith(expect.stringContaining("f159-lancement"));
    expect(journal).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "content-gen.campaign.add-slots",
        changes: expect.objectContaining({
          delta: 50,
          confirmationDepense: expect.objectContaining({ estimeUsd: 75, maxUsd: 150 }),
        }),
      }),
    );
  });

  it("le coût maximal a monté depuis l'écran : redemandé, rien n'est ajouté", async () => {
    const reponse = await coche(50);
    contexteMock.mockImplementation(() => ({ ...contexte(), coutMaxParContenuUsd: 6 }));
    const r = await incrementCampaignTarget("c1", 50, reponse);
    expect(r.ok ? "" : r.message).toContain("Les chiffres ont changé");
    expect(ecritures).not.toHaveBeenCalled();
  });

  it("un nouvel avertissement de budget : redemandé", async () => {
    const reponse = await coche(50);
    contexteMock.mockImplementation(() => contexte(2));
    const r = await incrementCampaignTarget("c1", 50, reponse);
    expect(r.ok).toBe(false);
    expect(ecritures).not.toHaveBeenCalled();
  });

  it("un autre nombre que celui montré : redemandé", async () => {
    const r = await incrementCampaignTarget("c1", 500, await coche(50));
    expect(r.ok).toBe(false);
    expect(ecritures).not.toHaveBeenCalled();
  });

  it("double clic : un seul ajout", async () => {
    const reponse = await coche(50);
    const r = await Promise.all([
      incrementCampaignTarget("c1", 50, reponse),
      incrementCampaignTarget("c1", 50, reponse),
    ]);
    expect(r.filter((x) => x.ok)).toHaveLength(1);
    expect(campagne!.totalTargetCount).toBe(150);
    expect(journal).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["archivée", { status: "paused", archivedAt: new Date() }, "archivée"],
    ["annulée", { status: "cancelled" }, "annulée"],
    ["terminée", { status: "completed" }, "en cours ou en pause"],
  ])("campagne %s : refus clair, rien n'est écrit", async (_n, champs, mot) => {
    const reponse = await coche(50);
    Object.assign(campagne!, champs);
    const r = await incrementCampaignTarget("c1", 50, reponse);
    expect(r.ok ? "" : r.message).toContain(mot);
    expect(ecritures).not.toHaveBeenCalled();
  });

  it.each([
    ["sans limite", { durationMode: "unlimited" }, "pas de limite"],
    [
      "date de fin passée, en pause",
      { status: "paused", endDate: new Date("2020-01-01") },
      "passée",
    ],
    ["date de fin passée, en cours", { endDate: new Date("2020-01-01") }, "passée"],
    ["total déjà dépassé", { totalTargetCount: 9, generatedCount: 40 }, "au moins 32"],
    ["0 article par jour", { dailyArticles: 0 }, "0 article par jour"],
  ])("%s : aucun article possible, refus sans montant", async (_n, champs, mot) => {
    Object.assign(campagne!, champs);
    const r = await incrementCampaignTarget("c1", 10, { confirmee: true, montants: "x" });
    expect(r.ok ? "" : r.message).toContain(mot);
    expect(r.ok ? null : r.confirmation).toBeUndefined();
    expect(ecritures).not.toHaveBeenCalled();
  });

  it.each([
    ["sequential", { currentCityIndex: 0 }],
    ["parallel", {}],
  ])(
    "mode %s : le parcours des villes repart au début seulement ville par ville",
    async (m, plus) => {
      campagne!.cityProcessingMode = m;
      await incrementCampaignTarget("c1", 50, await coche(50));
      expect(ecritures.mock.calls[0]![0].data).toEqual({
        totalTargetCount: { increment: 50 },
        estimatedCostUsd: { increment: 75 },
        ...plus,
      });
    },
  );

  it("rôle refusé : rien n'est lu ni écrit", async () => {
    authMock.mockResolvedValue({ user: { id: "u2", email: "b@x.test", role: "reader" } });
    await expect(
      incrementCampaignTarget("c1", 50, { confirmee: true, montants: "1|2||" }),
    ).rejects.toThrow("forbidden");
    expect(lectures).not.toHaveBeenCalled();
    expect(ecritures).not.toHaveBeenCalled();
  });
});
