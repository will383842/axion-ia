/**
 * @vitest-environment node
 * 558, sur un vrai Redis, le vrai BullMQ et une vraie base : le worker est tué plusieurs fois en plein
 * contrôle Google (faux Google). Le passage reprend où il en était ; un plantage sans fin échoue.
 *
 * Opt-in : `INSPECTION_TEST_DATABASE_URL` (base JETABLE, migrations appliquées, sans route) et
 * `INSPECTION_TEST_REDIS_URL` (base Redis VIDE : l'essai refuse de démarrer sinon, et la vide en partant).
 */
import { spawn, type ChildProcess } from "node:child_process";

import { Queue, type Job } from "bullmq";
import Redis from "ioredis";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { PrismaClient } from "../../../prisma/generated/client";

const BASE = process.env["INSPECTION_TEST_DATABASE_URL"];
const REDIS = process.env["INSPECTION_TEST_REDIS_URL"];
const FILE = "seo-pilotage";
const PREFIXE = `/fr/essai-558-${process.pid}-`;
const chemin = (i: number): string => `${PREFIXE}${String(i).padStart(4, "0")}`;
const pause = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

describe.skipIf(!BASE || !REDIS)("inspection coupée en plein passage", () => {
  const db = new PrismaClient({ datasources: { db: { url: BASE ?? "" } } });
  let redis: Redis;
  let file: Queue;
  let enfant: ChildProcess | null = null;

  beforeAll(async () => {
    redis = new Redis(REDIS!, { maxRetriesPerRequest: null });
    if ((await redis.dbsize()) !== 0) throw new Error("base Redis d'essai non vide : refus");
    // Le worker contrôle TOUTES les routes de la base : une route de trop fausserait les comptes.
    if ((await db.siteRoute.count()) !== 0) throw new Error("base d'essai non vide : refus");
    file = new Queue(FILE, { connection: new Redis(REDIS!, { maxRetriesPerRequest: null }) });
  });
  beforeEach(async () => {
    await redis.flushdb();
    await file.waitUntilReady();
  });
  afterEach(async () => {
    enfant?.kill("SIGKILL");
    enfant = null;
    await db.gscInspection.deleteMany({ where: { chemin: { startsWith: PREFIXE } } });
    await db.siteRoute.deleteMany({ where: { pathPattern: { startsWith: PREFIXE } } });
  });
  afterAll(async () => {
    await redis?.flushdb();
    await file?.close();
    redis?.disconnect();
    await db.$disconnect();
  });

  const semer = (n: number) =>
    db.siteRoute.createMany({
      data: Array.from({ length: n }, (_, i) => ({
        pathPattern: chemin(i),
        pathRendered: chemin(i),
        type: "static" as const,
        status: "live" as const,
        source: "essai-558",
        createdAt: new Date(Date.now() - 90 * 86_400_000),
      })),
    });

  async function demarrer(env: Record<string, string> = {}): Promise<ChildProcess> {
    const p = spawn(
      process.execPath,
      ["--import", "tsx", "tests/integration/seo-pilotage/outillage/inspection-worker.ts"],
      {
        env: {
          ...process.env,
          NODE_ENV: "production",
          SKIP_ENV_VALIDATION: "true",
          DATABASE_URL: BASE!,
          REDIS_URL: REDIS!,
          NEXT_PUBLIC_SITE_URL: "https://axion-ia.com",
          CONTENT_PILOTAGE_SEO: "true",
          GSC_PROPERTY_URL: "sc-domain:axion-ia.com",
          GSC_OAUTH_CLIENT_ID: "factice",
          GSC_OAUTH_CLIENT_SECRET: "factice",
          GSC_OAUTH_REFRESH_TOKEN: "factice",
          BULLMQ_DISABLED: "",
          ...env,
        },
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    enfant = p;
    let sortie = "";
    p.stderr!.on("data", (d) => (sortie += String(d)));
    await new Promise<void>((ok, non) => {
      p.stdout!.on("data", (d) => String(d).includes("PRET") && ok());
      p.once("exit", (c) => non(new Error(`worker sorti (${c}) avant d'être prêt : ${sortie}`)));
    });
    return p;
  }
  const sortie = (p: ChildProcess) =>
    p.exitCode !== null || p.signalCode !== null
      ? Promise.resolve()
      : new Promise<void>((ok) => p.once("exit", () => ok()));
  /** Pages vraiment écrites en base : première inspection de chacune, donc une ligne par page. */
  const pages = () => db.gscInspection.count({ where: { chemin: { startsWith: PREFIXE } } });
  const fileVide = async (): Promise<boolean> => {
    const c = await file.getJobCounts("active", "waiting", "delayed");
    return Object.values(c).every((v) => v === 0);
  };
  async function jusqua(cond: () => Promise<boolean>, quoi: string, ms = 30_000): Promise<void> {
    const fin = Date.now() + ms;
    while (!(await cond())) {
      if (Date.now() > fin) throw new Error(`délai dépassé : ${quoi}`);
      await pause(25);
    }
  }

  /** Coupure brutale : le verrou meurt avec le worker (10 min en vrai), puis la file rend le job. */
  async function oublierVerrou(): Promise<void> {
    for (const j of (await file.getJobs(["active"])) as Job[]) {
      await redis.del(`${file.toKey(j.id!)}:lock`);
      await redis.sadd(file.toKey("stalled"), j.id!);
    }
    await redis.del(file.toKey("stalled-check"));
  }
  /** Coupure propre : la suite attend une minute ; on ne l'attend pas. */
  async function avancerSuite(): Promise<void> {
    for (const j of (await file.getJobs(["delayed"])) as Job[]) await j.promote();
  }
  const poser = (jobId = "passage-planifie") =>
    file.add("inspection", { tache: "inspection", tick: "essai" }, { jobId, attempts: 1 });

  it("dix coupures, brutales et propres : aucun échec, chaque page contrôlée et comptée une fois", async () => {
    const N = 200;
    await semer(N);
    await poser();
    let brutales = 0;
    for (let c = 0; c < 10; c++) {
      const p = await demarrer();
      const avant = await pages();
      await jusqua(
        async () => {
          const [echec] = await file.getFailed();
          if (echec) throw new Error(`échec après ${c} coupure(s) : ${echec.failedReason}`);
          return (await pages()) >= avant + 13;
        },
        `avance avant la coupure ${c + 1}`,
      );
      // Sept brutales d'abord : bien plus que les trois départs que BullMQ permet à un job.
      const brutale = c < 7;
      p.kill(brutale ? "SIGKILL" : "SIGTERM");
      await sortie(p);
      if (brutale) {
        brutales++;
        await oublierVerrou();
      } else await avancerSuite();
    }
    await demarrer();
    await jusqua(fileVide, "fin du passage");

    expect(await file.getFailedCount()).toBe(0);
    const lignes = await db.gscInspection.groupBy({
      by: ["chemin"],
      where: { chemin: { startsWith: PREFIXE } },
      _count: true,
    });
    expect(lignes).toHaveLength(N);
    const passage = await redis.hgetall("seo:passage:inspection");
    // Une page finie au moment exact d'une coupure brutale peut manquer au compteur d'affichage.
    expect(Number(passage["pages"])).toBeLessThanOrEqual(N);
    expect(Number(passage["pages"])).toBeGreaterThanOrEqual(N - brutales);
    // Redemandées à Google : seulement les pages en vol d'une coupure brutale (cinq au plus).
    const appels = await redis.lrange("faux:appels", 0, -1);
    expect(new Set(appels).size).toBe(N);
    expect(appels.length - N).toBeLessThanOrEqual(brutales * 5);
    // Le quota compte chaque appel réellement parti, jamais moins.
    const cles = await redis.keys("gsc:inspection:quota:*");
    const compte = (await Promise.all(cles.map((k) => redis.hget(k, "rotation")))).reduce(
      (s, v) => s + Number(v),
      0,
    );
    expect(compte).toBeGreaterThanOrEqual(appels.length);
    expect(compte - appels.length).toBeLessThanOrEqual(brutales);
    const dernier = JSON.parse(
      (await redis.hget("seo:derniers-passages", "inspection"))!,
    ) as object;
    expect(dernier).toMatchObject({ issue: "fait" });
    expect(dernier).not.toHaveProperty("interrompuApres");
  }, 180_000);

  it("une page qui fait planter le worker à chaque fois : échec visible au 4e départ", async () => {
    await semer(60);
    const job = await poser();
    let departs = 0;
    for (; departs < 8 && !(await job.isFailed()); departs++) {
      const p = await demarrer({ FAUX_PLANTE: chemin(0) });
      await Promise.race([sortie(p), jusqua(() => job.isFailed(), "échec", 20_000)]);
      p.kill("SIGKILL");
      await sortie(p);
      await oublierVerrou();
    }
    expect(departs).toBe(4);
    expect((await file.getJob(job.id!))!.failedReason).toMatch(/^job (started|stalled) more than/);
    expect(await redis.llen("faux:appels")).toBe(3);
  }, 120_000);

  it("429 en plein passage : recul, puis toutes les pages sont contrôlées", async () => {
    await semer(60);
    await poser();
    await demarrer({ FAUX_REFUS_DE: "20", FAUX_REFUS_MS: "8000" });
    await jusqua(fileVide, "fin après les 429", 50_000);
    const heures = (await redis.lrange("faux:heures", 0, -1)).map(Number);
    const trous = heures.slice(1).map((h, i) => h - heures[i]!);
    expect(Math.max(...trous)).toBeGreaterThanOrEqual(5_000);
    // Cinq appels en vol au plus au premier refus, puis un seul par recul : jamais une rafale.
    const refus = Number(await redis.get("faux:refus"));
    expect(refus).toBeGreaterThanOrEqual(2);
    expect(refus).toBeLessThanOrEqual(7);
    expect(await db.gscInspection.count({ where: { chemin: { startsWith: PREFIXE } } })).toBe(60);
    expect(await file.getFailedCount()).toBe(0);
  }, 90_000);
});
