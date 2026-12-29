/**
 * Places du jour gardées par les articles d'avant aujourd'hui, contre un VRAI Postgres migré.
 * Les dates sont placées en 2000 : aucune autre ligne de la base n'est antérieure à ce « jour ».
 *
 * Sans `DATABASE_URL`, ce fichier ÉCHOUE — il ne se saute pas.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/prisma";
import {
  lireReportesBudget,
  lireReveilsDuLendemain,
} from "@/server/content-gen/queue/reportes-budget";

const PREFIXE = "essai-reportes-";
const DEBUT = new Date("2000-01-02T00:00:00Z");
const HIER = new Date("2000-01-01T10:00:00Z");
const CE_MATIN = new Date("2000-01-02T08:00:00Z");

async function nettoyer(): Promise<void> {
  await prisma.contentGenJob.deleteMany({ where: { idempotencyKey: { startsWith: PREFIXE } } });
  await prisma.coverageCampaign.deleteMany({ where: { name: { startsWith: PREFIXE } } });
}

async function campagne(nom: string, status: "running" | "paused") {
  return prisma.coverageCampaign.create({
    data: {
      name: `${PREFIXE}${nom}`,
      status,
      scope: "national",
      totalTargetCount: 30,
      typeDistribution: { blog_from_keywords: 100 },
      audienceMix: { "PME:entreprise_privee": 100 },
    },
    select: { id: true },
  });
}

async function article(cle: string, donnees: Record<string, unknown>, journal: Date[] = []) {
  const { id } = await prisma.contentGenJob.create({
    data: {
      idempotencyKey: `${PREFIXE}${cle}`,
      contentType: "blog_from_keywords",
      inputPayload: {},
      primaryProvider: "anthropic",
      createdAt: HIER,
      updatedAt: HIER,
      ...donnees,
    },
    select: { id: true },
  });
  for (const timestamp of journal) {
    await prisma.generationLog.create({
      data: { jobId: id, step: "kb_retrieve", message: "Job found", timestamp },
    });
  }
  return id;
}

beforeAll(async () => {
  if (!process.env["DATABASE_URL"]) throw new Error("DATABASE_URL absente : banc impossible");
  await nettoyer();
});

afterAll(async () => {
  await nettoyer();
  await prisma.$disconnect();
});

describe("places du jour contre un vrai Postgres", () => {
  it("les reportés d'une campagne en pause ne retiennent aucune place", async () => {
    const pause = await campagne("pause", "paused");
    const active = await campagne("active", "running");
    const reporte = { errorMessage: "report_plafond_jour" };
    for (let i = 0; i < 15; i += 1) {
      await article(`pause-${i}`, { ...reporte, campaignId: pause.id });
    }
    const attendu = await article("active", { ...reporte, campaignId: active.id });
    const r = await lireReportesBudget(DEBUT);
    expect(r.total).toBe(1);
    expect([...r.enAttente]).toEqual([attendu]);
    await nettoyer();
  });

  it("commencé ce jour pour la première fois puis en boucle qualité : la place reste prise", async () => {
    const corrige = {
      status: "quality_improving",
      startedAt: CE_MATIN,
      qualityImprovementAttempts: 1,
    };
    await article("premiere-ecriture", corrige, [CE_MATIN]);
    // Écrit la veille et seulement corrigé ce jour : sa place a été prise la veille.
    await article("ancien-corrige", corrige, [HIER, CE_MATIN]);
    const r = await lireReportesBudget(DEBUT);
    expect(r).toMatchObject({ total: 1, ecrits: 1 });
    await nettoyer();
  });

  it("réveils du lendemain : seuls les articles comptés ce jour d'une campagne active", async () => {
    const pause = await campagne("pause", "paused");
    const active = await campagne("active", "running");
    const reporte = { errorMessage: "report_plafond_jour: 1", campaignId: active.id };
    const attendus = [
      await article("cree", { ...reporte, createdAt: CE_MATIN }),
      await article("commence", { ...reporte, startedAt: CE_MATIN }),
      await article("relance", { ...reporte, retryCount: 1, updatedAt: CE_MATIN }),
      await article("sans-campagne", { ...reporte, campaignId: null, createdAt: CE_MATIN }),
    ];
    await article("ancien", reporte);
    await article("en-pause", { ...reporte, campaignId: pause.id, createdAt: CE_MATIN });
    await article("sans-report", { campaignId: active.id, createdAt: CE_MATIN });
    expect((await lireReveilsDuLendemain(DEBUT)).sort()).toEqual(attendus.sort());
    await nettoyer();
  });

  it("même résultat que le filtre sur la relation `logs`, sur toutes les combinaisons", async () => {
    const pause = await campagne("eq-pause", "paused");
    const active = await campagne("eq-active", "running");
    let n = 0;
    for (const status of ["queued", "needs_review", "quality_improving", "cancelled"]) {
      for (const startedAt of [null, HIER, CE_MATIN]) {
        for (const errorMessage of [null, "autre", "report_plafond_jour: 1"]) {
          for (const qualityImprovementAttempts of [0, 1]) {
            for (const journal of [[], [HIER], [CE_MATIN], [HIER, CE_MATIN]]) {
              n += 1;
              await article(
                `eq-${n}`,
                {
                  status,
                  startedAt,
                  errorMessage,
                  qualityImprovementAttempts,
                  campaignId: [null, active.id, pause.id][n % 3],
                  ...(n % 7 === 0 ? { retryCount: 1, updatedAt: CE_MATIN } : {}),
                },
                journal,
              );
            }
          }
        }
      }
    }
    const marque = { startsWith: "report_plafond_" };
    const reference = await prisma.contentGenJob.findMany({
      where: {
        createdAt: { lt: DEBUT },
        status: { not: "cancelled" },
        OR: [
          {
            startedAt: { gte: DEBUT },
            OR: [
              { errorMessage: marque },
              { qualityImprovementAttempts: 0 },
              { logs: { none: { step: "kb_retrieve", timestamp: { lt: DEBUT } } } },
            ],
          },
          {
            status: "queued",
            errorMessage: marque,
            OR: [
              { campaignId: null },
              {
                campaign: {
                  status: { in: ["running", "scheduled", "completed"] },
                  archivedAt: null,
                },
              },
            ],
          },
        ],
        NOT: { retryCount: { gt: 0 }, updatedAt: { gte: DEBUT } },
      },
      select: { id: true, startedAt: true },
    });
    const r = await lireReportesBudget(DEBUT);
    const enAttente = reference.filter((j) => !j.startedAt || j.startedAt < DEBUT).map((j) => j.id);
    expect(reference.length).toBeGreaterThan(50);
    expect(r.total).toBe(reference.length);
    expect(r.ecrits).toBe(reference.length - enAttente.length);
    expect([...r.enAttente].sort()).toEqual(enAttente.sort());
    await nettoyer();
  });
});
