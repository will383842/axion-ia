/**
 * Retrait des anciens articles jamais publiés, contre un VRAI Postgres migré
 * (`pnpm test:integration tests/integration/retrait-jamais-publies`). 63 fiches approuvées jamais
 * publiées, à côté d'articles en ligne : aucune ligne en moins, aucun article modifié, mêmes
 * dépenses, et leurs sujets ne se réécrivent ni ne se relancent.
 *
 * Aucune clé, aucun appel payant, pas de Redis : la file de publication est injectée.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Queue } from "bullmq";
import { prisma } from "@/lib/prisma";
import {
  listerCandidatsRetrait,
  retirerJamaisPublies,
} from "@/server/content-gen/publication/retrait-jamais-publies";
import {
  compterFichesARattraper,
  listerFichesMisesDeCote,
} from "@/server/content-gen/publication/rattrapage-publication";
import { WHERE_APPROUVE_A_PUBLIER } from "@/server/content-gen/shared/filtres-suivi-publications";
import { checkDedup } from "@/server/content-gen/quality/dedup-guard";
import {
  __reinitialiserCacheMotsClesVises,
  chargerMotsClesDejaVises,
  motCleDejaVise,
} from "@/server/content-gen/lib/mot-cle-deja-vise";
import { lireContenusEnFile } from "@/server/content-gen/plan-365/controle-doublon-io";
import { requeueContentGenJob } from "@/server/content-gen/recovery/backlog-recovery";
import { remettreJobEnJeu, lireVuePlan365 } from "@/server/content-gen/plan-365/vue-console-io";
import { PREFIXE_CLE_PLAN_365 } from "@/server/content-gen/plan-365/plan-365";
import { retryJob } from "@/server/actions/content-gen/jobs";
import { MESSAGE_RETIRE } from "@/server/content-gen/publication/retrait-marque";

vi.mock("@/auth", () => ({ auth: async () => null }));
vi.mock("@/server/actions/content-gen/_auth", () => {
  const session = async () => ({ userId: "u", email: "a@example.test", role: "super_admin" });
  return { requireAdmin: session, requireSuperAdmin: session };
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));
vi.mock("@/server/content-gen/shared/activity-log", () => ({ logActivity: vi.fn() }));

const JOUR = 86_400_000;
const ilYA = (j: number) => new Date(Date.now() - j * JOUR);
const deps = { enVol: async () => false };

/** Des titres et des mots-clés sans parenté : les contrôles de doublon ne les confondent pas. */
const MOTS =
  "boulangerie fromagerie menuiserie plomberie serrurerie vitrerie charpente toiture maçonnerie carrosserie".split(
    " ",
  );
const LIEUX = "Annecy Belfort Cahors Dax Evreux Foix Gap".split(" ");
const sujet = (n: number) => `${MOTS[n % 10]} artisanale de ${LIEUX[n % 7]} numéro ${n}`;

const ids: string[] = [];
const idsArticles: string[] = [];
let planJobId = "";

async function fiche(n: number): Promise<string> {
  const actualite = n >= 52;
  const plan = n === 0;
  const job = await prisma.contentGenJob.create({
    data: {
      idempotencyKey: plan ? `${PREFIXE_CLE_PLAN_365}ESSAI-RETRAIT` : `essai-retrait-${n}`,
      contentType: actualite ? "blog_from_rss" : "blog_article",
      status: "needs_review",
      primaryProvider: "anthropic",
      inputPayload: { primaryKeyword: sujet(n), title: `Guide ${sujet(n)}` },
      outputJsonRaw: {
        title: `Guide ${sujet(n)}`,
        bodyHtml: `<p>Texte secret ${n}</p>`,
        faq: [{ question: "q", answer: "r" }],
      },
      costUsd: "0.1234",
      errorMessage: plan ? "Keyword lock held" : null,
      createdAt: ilYA(40),
      completedAt: ilYA(39),
    },
    select: { id: true },
  });
  await prisma.reviewQueue.create({
    data: { jobId: job.id, status: "approved", reviewedAt: ilYA(30) },
  });
  if (plan) planJobId = job.id;
  return job.id;
}

async function comptes(): Promise<Record<string, number>> {
  const tables = await prisma.$queryRawUnsafe<Array<{ t: string }>>(
    "SELECT tablename AS t FROM pg_tables WHERE schemaname = 'public' ORDER BY 1",
  );
  const sortie: Record<string, number> = {};
  for (const { t } of tables) {
    const r = await prisma.$queryRawUnsafe<Array<{ n: number }>>(
      `SELECT count(*)::int AS n FROM "${t}"`,
    );
    sortie[t] = r[0]!.n;
  }
  return sortie;
}

const depenses = async () => ({
  jobs: (
    await prisma.contentGenJob.aggregate({ _sum: { costUsd: true } })
  )._sum.costUsd?.toString(),
  journal: (
    await prisma.costLedger.aggregate({ _sum: { costUsd: true } })
  )._sum.costUsd?.toString(),
});

const articlesBruts = () =>
  prisma.article.findMany({ include: { translations: true }, orderBy: { id: "asc" } });

beforeAll(async () => {
  for (let n = 0; n < 63; n += 1) ids.push(await fiche(n));
  // À côté : des articles en ligne, dont un né d'une fiche encore « approuvée ».
  for (let n = 0; n < 5; n += 1) {
    const jobId = n === 0 ? await fiche(100) : null;
    const a = await prisma.article.create({
      data: {
        status: "published",
        publishedAt: ilYA(20),
        ...(jobId ? { generatedByJobId: jobId } : {}),
        translations: {
          create: {
            locale: "fr",
            slug: `essai-retrait-en-ligne-${n}`,
            title: `En ligne ${n}`,
            body: "<p>corps</p>",
          },
        },
      },
      select: { id: true },
    });
    idsArticles.push(a.id);
  }
});

afterAll(async () => {
  await prisma.article.deleteMany({ where: { id: { in: idsArticles } } });
  await prisma.contentGenJob.deleteMany({
    where: { idempotencyKey: { startsWith: "essai-retrait-" } },
  });
  await prisma.contentGenJob.deleteMany({
    where: { idempotencyKey: `${PREFIXE_CLE_PLAN_365}ESSAI-RETRAIT` },
  });
});

describe("63 anciens articles jamais publiés, sur une vraie base", () => {
  it("les liste, les neutralise sans rien effacer, puis ne les réveille plus", async () => {
    const liste = await listerCandidatsRetrait(prisma, deps);
    expect(liste.lignes).toHaveLength(63);
    const [avant, coutAvant, artAvant] = [await comptes(), await depenses(), await articlesBruts()];

    const demande = { nombre: 63, empreinte: liste.empreinte };
    // Double clic : deux gestes en même temps, un seul passe.
    const deux = await Promise.all([
      retirerJamaisPublies(prisma, demande, deps),
      retirerJamaisPublies(prisma, demande, deps),
    ]);
    expect(deux.filter((r) => r.ok)).toHaveLength(1);

    expect(await comptes()).toEqual(avant);
    expect(await depenses()).toEqual(coutAvant);
    expect(await articlesBruts()).toEqual(artAvant);
    const jobs = await prisma.contentGenJob.findMany({
      where: { id: { in: ids } },
      include: { reviewQueue: true },
    });
    for (const j of jobs) {
      expect(j.status).toBe("cancelled");
      expect(j.reviewQueue?.status).toBe("rejected");
      expect(j.createdAt.getTime()).toBeLessThan(Date.now() - 39 * JOUR);
      expect(j.updatedAt.getTime()).toBeGreaterThan(0);
      expect(JSON.stringify(j.outputJsonRaw)).not.toContain("Texte secret");
    }

    // Plus dans aucune liste d'attente.
    expect((await listerCandidatsRetrait(prisma, deps)).lignes).toHaveLength(0);
    expect(
      await prisma.reviewQueue.count({
        where: { AND: [WHERE_APPROUVE_A_PUBLIER, { jobId: { in: ids } }] },
      }),
    ).toBe(0);
    expect(await compterFichesARattraper(prisma)).toEqual({ nombre: 0, plafonne: false });
    expect(await listerFichesMisesDeCote(prisma, 100)).toHaveLength(0);

    // Leurs sujets comptent toujours : pas de réécriture spontanée.
    const doublon = await checkDedup({ title: `Guide ${sujet(3)}` });
    expect(doublon.passed).toBe(false);
    __reinitialiserCacheMotsClesVises();
    expect(motCleDejaVise(sujet(4), await chargerMotsClesDejaVises())).toBe(true);
    expect((await lireContenusEnFile({})).map((c) => c.titre)).toContain(`Guide ${sujet(5)}`);

    // Relance refusée côté serveur.
    const ligne = await prisma.contentGenJob.findUniqueOrThrow({ where: { id: ids[1]! } });
    const file = { getJob: vi.fn(), add: vi.fn() } as unknown as Queue;
    expect(
      await requeueContentGenJob(file, {
        ...ligne,
        targetSearchIntent: String(ligne.targetSearchIntent),
      }),
    ).toBe(false);
    expect(
      await requeueContentGenJob(file, {
        id: ligne.id,
        contentType: ligne.contentType,
        targetSearchIntent: "informational",
        inputPayload: ligne.inputPayload,
        retryCount: 0,
      }),
    ).toBe(false);
    expect(file.add).not.toHaveBeenCalled();
    expect(await retryJob(ids[1]!)).toEqual({ ok: false, message: MESSAGE_RETIRE });
    expect((await remettreJobEnJeu(planJobId)).ok).toBe(false);
    const vue = await lireVuePlan365();
    expect(JSON.stringify(vue)).not.toContain(planJobId);
    const apres = await prisma.contentGenJob.findUniqueOrThrow({ where: { id: ids[1]! } });
    expect(apres.status).toBe("cancelled");
    expect(apres.outputJsonRaw).toEqual(ligne.outputJsonRaw);
  }, 120_000);
});
