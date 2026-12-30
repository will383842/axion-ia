/**
 * « Ajouter des articles » contre un VRAI Postgres migré : le même écran envoyé deux fois EN MÊME
 * TEMPS n'ajoute qu'une fois ; une campagne archivée ne reçoit rien. Simulés : session, Next, journal.
 *
 * Sans `DATABASE_URL`, ce fichier ÉCHOUE — il ne se saute pas.
 */

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/auth", () => ({
  auth: async () => ({ user: { id: "u-essai", email: "essai@exemple.test", role: "admin" } }),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/server/content-gen/shared/activity-log", () => ({
  logActivity: async () => undefined,
}));

import { prisma } from "@/lib/prisma";
import { incrementCampaignTarget } from "@/server/actions/content-gen/coverage";
import { lireAjout } from "@/server/content-gen/campaigns/ajout";

const PREFIXE = "essai-ajout-";

async function nettoyer(): Promise<void> {
  await prisma.coverageCampaign.deleteMany({ where: { name: { startsWith: PREFIXE } } });
}

/** Une campagne en pause (elle n'occupe pas le plafond commun) et la réponse de l'écran. */
async function preparer(nom: string) {
  const c = await prisma.coverageCampaign.create({
    data: {
      name: `${PREFIXE}${nom}`,
      status: "paused",
      scope: "national",
      totalTargetCount: 9,
      typeDistribution: { blog_from_keywords: 100 },
      audienceMix: { "PME:entreprise_privee": 100 },
      dailyArticles: 3,
    },
    select: { id: true },
  });
  const plan = await lireAjout(prisma, c.id, 50, new Date());
  if (!plan.ok) throw new Error(plan.message);
  return { id: c.id, reponse: { confirmee: true, montants: plan.avertissement.montants } };
}

const total = async (id: string) =>
  (await prisma.coverageCampaign.findUniqueOrThrow({ where: { id } })).totalTargetCount;

beforeAll(async () => {
  if (!process.env["DATABASE_URL"]) throw new Error("DATABASE_URL absente : banc impossible");
  await nettoyer();
});

afterAll(async () => {
  await nettoyer();
  await prisma.$disconnect();
});

describe("ajout d'articles contre un vrai Postgres", () => {
  it("le même envoi deux fois en même temps : un seul ajout", async () => {
    for (let i = 0; i < 5; i += 1) {
      const { id, reponse } = await preparer(`double-${i}`);
      const r = await Promise.all([
        incrementCampaignTarget(id, 50, reponse),
        incrementCampaignTarget(id, 50, reponse),
      ]);
      expect(r.filter((x) => x.ok)).toHaveLength(1);
      expect(await total(id)).toBe(59);
    }
  });

  it("campagne archivée entre-temps : rien n'est ajouté", async () => {
    const { id, reponse } = await preparer("archivee");
    await prisma.coverageCampaign.update({ where: { id }, data: { archivedAt: new Date() } });
    const r = await incrementCampaignTarget(id, 50, reponse);
    expect(r.ok ? "" : r.message).toContain("archivée");
    expect(await total(id)).toBe(9);
  });
});
