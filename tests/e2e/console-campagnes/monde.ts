// Décor du bac à sable « écrans de campagnes » : base LOCALE et jetable seulement, données fictives.
import Redis from "ioredis";

import { PrismaClient } from "../../../prisma/generated/client/index.js";
import { hashPassword } from "../../../src/lib/auth-password";
import { chiffrerSecret2FA } from "../../../src/lib/auth-2fa-secret";
import { ADMIN_DEV_TOTP_SECRET } from "../../../prisma/seeds/identifiants-admin-dev";

export function verifierBacASable(env: NodeJS.ProcessEnv = process.env): void {
  if (env["CAMPAGNES_BAC_A_SABLE"] !== "1") throw new Error("CAMPAGNES_BAC_A_SABLE=1 requis");
  const base = new URL(env["DATABASE_URL"] ?? "postgresql://x@invalide/x");
  if (!["localhost", "127.0.0.1"].includes(base.hostname)) throw new Error("base non locale");
  if (!/(e2e|test|bac)/i.test(base.pathname)) throw new Error("base hors bac à sable");
  const redis = new URL(env["REDIS_URL"] ?? "redis://invalide");
  if (!["localhost", "127.0.0.1"].includes(redis.hostname)) throw new Error("Redis non local");
  for (const k of Object.keys(env)) {
    if (
      /^(OPENAI|PERPLEXITY|VOYAGE|UNSPLASH)_|^ANTHROPIC_API|^SMTP_(USER|PASS)$/.test(k) &&
      env[k]
    ) {
      throw new Error(`clé de fournisseur présente (${k}) : essai refusé`);
    }
  }
}
// Hors bac à sable les specs se sautent (la CI balaie tests/e2e) : l'import seul ne doit rien faire.
if (process.env["CAMPAGNES_BAC_A_SABLE"] === "1") verifierBacASable();

export const prisma = new PrismaClient();
export const redis = new Redis(process.env["REDIS_URL"] ?? "redis://127.0.0.1:6379", {
  lazyConnect: true,
});

export const ROLES = [
  "super_admin",
  "admin",
  "editor",
  "reader",
  "secretaire",
  "responsable_qualite",
] as const;
export type Role = (typeof ROLES)[number];
export const MOT_DE_PASSE = "EssaiCampagnes!2026-fictif";
export const courriel = (r: Role) => `essai-${r.replace("_", "-")}@exemple.invalid`;

export async function semerComptes(): Promise<void> {
  verifierBacASable();
  const passwordHash = await hashPassword(MOT_DE_PASSE);
  for (const role of ROLES) {
    const c = await prisma.adminUser.upsert({
      where: { email: courriel(role) },
      update: { passwordHash, role, status: "active" },
      create: {
        name: `Essai ${role}`,
        email: courriel(role),
        passwordHash,
        role,
        status: "active",
      },
    });
    await prisma.adminUser.update({
      where: { id: c.id },
      data: {
        twoFactorEnabled: true,
        twoFactorVerified: true,
        twoFactorSecret: chiffrerSecret2FA(c.id, ADMIN_DEV_TOTP_SECRET),
      },
    });
  }
}

export async function reglage(key: string, value: unknown): Promise<void> {
  await prisma.contentGenConfig.upsert({
    where: { key },
    update: { value: value as never },
    create: { key, value: value as never },
  });
}

/** Efface campagnes, travaux, plafonds et clés Redis (dont la file) : chaque essai part de zéro. */
export async function viderMonde(): Promise<void> {
  verifierBacASable();
  await prisma.article.updateMany({
    where: { campaignId: { not: null } },
    data: { campaignId: null },
  });
  await prisma.contentGenJob.deleteMany({});
  await prisma.coverageCampaign.deleteMany({});
  await prisma.contentGenConfig.deleteMany({
    where: {
      OR: [
        { key: { in: ["generator_daily_budget_usd", "daily_generation_cap", "policies"] } },
        { key: { contains: "titres" } },
        { key: "campaign_pause_history" },
      ],
    },
  });
  await prisma.providerConfig.deleteMany({});
  await redis.flushdb();
  await reglage("generator_daily_budget_usd", 100);
  await reglage("daily_generation_cap", 60);
}

export interface Poser {
  name: string;
  status?: "draft" | "scheduled" | "running" | "paused" | "completed" | "cancelled";
  daily?: number;
  total?: number;
  published?: number;
  archived?: boolean;
  startDays?: number;
  weights?: Record<string, number>;
}

export async function poser(p: Poser) {
  const statut = p.status ?? "draft";
  const jours = (n: number) => new Date(Date.now() + n * 86_400_000);
  return prisma.coverageCampaign.create({
    data: {
      name: p.name,
      status: statut,
      scope: "national" as never,
      serviceSector: "audits",
      totalTargetCount: p.total ?? 5,
      publishedCount: p.published ?? 0,
      generatedCount: statut === "completed" ? (p.total ?? 5) : 0,
      typeDistribution: {},
      audienceMix: { default: 100 },
      dailyArticles: p.daily ?? 1,
      mixMode: "percentage",
      contentTypeWeights: p.weights ?? { blog_article: 100 },
      ...(p.startDays !== undefined ? { startDate: jours(p.startDays) } : {}),
      ...(statut === "running" || statut === "paused" ? { startedAt: jours(-3) } : {}),
      ...(statut === "paused" ? { pausedAt: jours(-1) } : {}),
      ...(statut === "completed" ? { completedAt: jours(-1), endDate: jours(-1) } : {}),
      ...(p.archived ? { archivedAt: jours(-1) } : {}),
    },
  });
}

/** Une campagne dans chaque état. */
export async function semerEtats() {
  return {
    brouillon: await poser({ name: "Essai brouillon" }),
    programmee: await poser({ name: "Essai programmée", status: "scheduled", startDays: 10 }),
    enCours: await poser({ name: "Essai en cours", status: "running", daily: 2, total: 20 }),
    pause: await poser({ name: "Essai en pause", status: "paused" }),
    terminee: await poser({ name: "Essai terminée", status: "completed", published: 5 }),
    annulee: await poser({ name: "Essai annulée", status: "cancelled" }),
    archivee: await poser({ name: "Essai archivée", status: "paused", archived: true }),
  };
}

export const campagne = (id: string) => prisma.coverageCampaign.findUnique({ where: { id } });
export const nbTravaux = () => prisma.contentGenJob.count();
/** Travaux présents dans la file BullMQ « content-gen » (aucun worker ne tourne). */
export async function clesFile(): Promise<string[]> {
  return (await redis.keys("bull:content-gen:*")).filter(
    (k) => !/:(meta|id|events|stalled-check|marker)$/.test(k),
  );
}
/** Lignes d'audit d'une action (l'identifiant de campagne, un cuid, est rangé dans `changes.cibleId`). */
export const journal = (action: string, id?: string) =>
  prisma.activityLog.count({
    where: { action, ...(id ? { changes: { path: ["cibleId"], equals: id } } : {}) },
  });
