/**
 * VERROU DE LANCEMENT DES CAMPAGNES, contre un VRAI Postgres migré
 * (`pnpm test:integration tests/integration/campagnes`) : des lancements envoyés
 * EN MÊME TEMPS, sur des connexions distinctes, doivent
 *   (a) ne démarrer qu'UNE fois la même campagne ;
 *   (b) ne jamais faire dépasser, à deux campagnes, le plafond commun ni le budget du jour.
 * Les jetons sont tous différents : c'est le verrou et les écritures gardées qui sont éprouvés,
 * pas le jeton. Sont simulés : la session, Next, Redis (jeton) et le journal d'activité.
 *
 * Sans `DATABASE_URL`, ce fichier ÉCHOUE — il ne se saute pas.
 */

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const jetons = new Set<string>();

vi.mock("@/auth", () => ({
  auth: async () => ({ user: { id: "u-essai", email: "essai@exemple.test", role: "admin" } }),
}));
vi.mock("@/lib/prefixe-admin", () => ({ prefixeAdminAttendu: () => "pfx-essai" }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/features/console-contenus/contrat-serveur", () => ({
  rafraichirCompteurs: () => undefined,
}));
vi.mock("@/lib/redis", () => ({
  redis: {
    set: async (cle: string) => {
      if (jetons.has(cle)) return null;
      jetons.add(cle);
      return "OK";
    },
  },
}));
vi.mock("@/server/content-gen/shared/activity-log", () => ({
  logActivity: async () => undefined,
}));

import { prisma } from "@/lib/prisma";
import { confirmerLancement } from "@/features/console-contenus/campagnes/lancer-actions";
import { lireLancement } from "@/features/console-contenus/campagnes/lire-lancer";
import { launchCampaign } from "@/server/actions/content-gen/coverage";

const PREFIXE = "essai-verrou-";
const CLES = ["generator_daily_budget_usd", "daily_generation_cap", "policies"] as const;
let sauvegarde: Array<{ key: string; value: unknown }> = [];
let dejaEngage = 0;
let numero = 0;

async function regler(key: (typeof CLES)[number], value: unknown): Promise<void> {
  await prisma.contentGenConfig.upsert({
    where: { key },
    create: { key, value: value as never },
    update: { value: value as never },
  });
}

async function creer(totalTargetCount = 9): Promise<string> {
  numero += 1;
  const c = await prisma.coverageCampaign.create({
    data: {
      name: `${PREFIXE}${numero}`,
      status: "draft",
      scope: "national",
      totalTargetCount,
      typeDistribution: { blog_from_keywords: 100 },
      audienceMix: { "PME:entreprise_privee": 100 },
      dailyArticles: 3,
    },
    select: { id: true },
  });
  return c.id;
}

async function formulaire(id: string): Promise<FormData> {
  const plan = await lireLancement(id, new Date());
  if (!plan.ok) throw new Error(plan.message);
  const r = plan.recap;
  const f = new FormData();
  f.set("id", id);
  f.set("statut", r.statut);
  f.set("rythmeAffiche", String(r.rythmeReel));
  f.set("restantAffiche", String(r.restant ?? ""));
  f.set("maxAffiche", String(r.coutMaxUsd ?? ""));
  f.set("coutAffiche", String(r.coutMaxParContenuUsd));
  f.set("relectureAffiche", r.relectureObligatoire ? "1" : "0");
  f.set("departAffiche", r.departImmediat ? "1" : "0");
  f.set("debutAffiche", r.debutJour);
  f.set("pauseAffiche", r.pauseDepuis);
  numero += 1;
  f.set("jeton", `jeton-essai-verrou-${numero}`);
  return f;
}

/** L'adresse de retour de l'action : `fait` = réussi, `erreur` = refusé. */
async function envoyer(f: FormData): Promise<URL> {
  try {
    await confirmerLancement(f);
  } catch (e) {
    const m = (e as Error).message;
    if (m.startsWith("NEXT_REDIRECT:")) return new URL(m.slice(14), "http://x");
    throw e;
  }
  throw new Error("pas de redirection");
}

const enCours = () =>
  prisma.coverageCampaign.findMany({
    where: { name: { startsWith: PREFIXE }, status: "running" },
    select: { id: true, dailyArticles: true },
  });

async function nettoyer(): Promise<void> {
  await prisma.coverageCampaign.deleteMany({ where: { name: { startsWith: PREFIXE } } });
}

beforeAll(async () => {
  if (!process.env["DATABASE_URL"]) throw new Error("DATABASE_URL absente : banc impossible");
  sauvegarde = await prisma.contentGenConfig.findMany({ where: { key: { in: [...CLES] } } });
  await nettoyer();
  const somme = await prisma.coverageCampaign.aggregate({
    _sum: { dailyArticles: true },
    where: { status: { in: ["running", "scheduled"] } },
  });
  dejaEngage = somme._sum.dailyArticles ?? 0;
  // Sans cela, la relecture obligatoire plafonne à 3 par jour.
  await regler("policies", { publicationSansRelectureAutorisee: true });
});

beforeEach(async () => {
  await nettoyer();
  jetons.clear();
});

afterAll(async () => {
  await nettoyer();
  await prisma.contentGenConfig.deleteMany({ where: { key: { in: [...CLES] } } });
  for (const l of sauvegarde) await regler(l.key as (typeof CLES)[number], l.value);
  await prisma.$disconnect();
});

const ESSAIS = 5;

describe("lancements simultanés contre un vrai Postgres", () => {
  it("(a) la même campagne envoyée deux fois : un seul démarrage", async () => {
    await regler("daily_generation_cap", { maxPerDay: dejaEngage + 100 });
    await regler("generator_daily_budget_usd", 1000);
    for (let i = 0; i < ESSAIS; i += 1) {
      await nettoyer();
      const id = await creer();
      const [f1, f2] = [await formulaire(id), await formulaire(id)];
      const r = await Promise.all([envoyer(f1), envoyer(f2)]);
      expect(r.filter((u) => u.searchParams.has("fait"))).toHaveLength(1);
      expect(await enCours()).toHaveLength(1);
    }
  });

  it("(b) deux campagnes, place pour une seule au PLAFOND : une seule part", async () => {
    await regler("daily_generation_cap", { maxPerDay: dejaEngage + 4 });
    await regler("generator_daily_budget_usd", 1000);
    for (let i = 0; i < ESSAIS; i += 1) {
      await nettoyer();
      const [a, b] = [await creer(), await creer()];
      const [fa, fb] = [await formulaire(a), await formulaire(b)];
      const r = await Promise.all([envoyer(fa), envoyer(fb)]);
      expect(r.filter((u) => u.searchParams.has("fait"))).toHaveLength(1);
      const parties = await enCours();
      expect(parties.reduce((s, c) => s + c.dailyArticles, 0)).toBeLessThanOrEqual(4);
      expect(parties).toHaveLength(1);
    }
  });

  it("(b) deux campagnes, BUDGET pour une seule : la seconde redemande une confirmation", async () => {
    await regler("daily_generation_cap", { maxPerDay: dejaEngage + 100 });
    // 3 $ par contenu : (déjà engagé + 3) × 3 passe, + 3 de plus ne passe pas.
    await regler("generator_daily_budget_usd", (dejaEngage + 3) * 3 + 1);
    for (let i = 0; i < ESSAIS; i += 1) {
      await nettoyer();
      // 3 articles = 9 $ au maximum : seule, chaque campagne tient dans le budget.
      const [a, b] = [await creer(3), await creer(3)];
      const [fa, fb] = [await formulaire(a), await formulaire(b)];
      const r = await Promise.all([envoyer(fa), envoyer(fb)]);
      expect(r.filter((u) => u.searchParams.has("fait"))).toHaveLength(1);
      expect(r.map((u) => u.searchParams.get("erreur")).join(" ")).toContain(
        "Je confirme cette dépense",
      );
      expect(await enCours()).toHaveLength(1);
    }
  });

  it("(b) ancien écran et console en même temps : jamais les deux", async () => {
    await regler("daily_generation_cap", { maxPerDay: dejaEngage + 4 });
    await regler("generator_daily_budget_usd", 1000);
    for (let i = 0; i < ESSAIS; i += 1) {
      await nettoyer();
      const [a, b] = [await creer(), await creer()];
      const fb = await formulaire(b);
      await Promise.all([launchCampaign(a, "draft"), envoyer(fb)]);
      expect(await enCours()).toHaveLength(1);
    }
  });
});
