/**
 * Journal des déploiements (P-obs-3a). Alimenté par `api/internal/deploy-notify`.
 *
 * - Écriture : `SEO_JOURNAL_DEPLOIEMENTS_ENABLED="true"` exact, sinon rien ne touche la base.
 * - Relevé : `SEO_DEPLOIEMENTS_RELEVE_ENABLED="true"` exact, sinon `null`.
 * Les deux sont ÉTEINTS par défaut, lus à l'exécution. Idempotent : `cle` unique, upsert à `update` vide.
 * Au build GitHub Actions (base `stub.invalid`) : aucune écriture. Une panne de base ne lève jamais.
 */
import crypto from "node:crypto";
import type { PrismaClient } from "../../../../prisma/generated/client";

type Env = Readonly<Record<string, string | undefined>>;

export const RELEVE_MAX = 200;

export function journalActif(env: Env = process.env): boolean {
  return env["SEO_JOURNAL_DEPLOIEMENTS_ENABLED"] === "true";
}

export function releveActif(env: Env = process.env): boolean {
  return env["SEO_DEPLOIEMENTS_RELEVE_ENABLED"] === "true";
}

export interface EntreeDeploiement {
  readonly sha: string;
  readonly success: boolean;
  readonly cible?: string | undefined;
  readonly runId?: string | undefined;
  readonly prs?: readonly number[] | undefined;
  readonly branch?: string | undefined;
}

export function cleDeploiement(e: Pick<EntreeDeploiement, "sha" | "runId" | "cible">): string {
  return crypto
    .createHash("sha256")
    .update(`${e.sha}|${e.runId ?? ""}|${e.cible ?? ""}`, "utf8")
    .digest("hex");
}

export type IssueJournal =
  | { readonly issue: "saute"; readonly motif: string }
  | { readonly issue: "fait" }
  | { readonly issue: "erreur" };

export async function enregistrerDeploiement(
  prisma: Pick<PrismaClient, "seoDeploiement">,
  e: EntreeDeploiement,
  env: Env = process.env,
): Promise<IssueJournal> {
  if (!journalActif(env)) return { issue: "saute", motif: "interrupteur_eteint" };
  if (env["DATABASE_URL"]?.includes("stub.invalid")) return { issue: "saute", motif: "build_stub" };
  try {
    await prisma.seoDeploiement.upsert({
      where: { cle: cleDeploiement(e) },
      update: {},
      create: {
        cle: cleDeploiement(e),
        sha: e.sha,
        succes: e.success,
        cible: e.cible ?? null,
        runId: e.runId ?? null,
        ...(e.prs && e.prs.length > 0 ? { prs: [...e.prs] } : {}),
        branche: e.branch ?? null,
      },
    });
    return { issue: "fait" };
  } catch {
    return { issue: "erreur" };
  }
}

export async function releverDeploiements(
  prisma: Pick<PrismaClient, "seoDeploiement">,
  limite: number,
  env: Env = process.env,
) {
  if (!releveActif(env)) return null;
  const take = Math.min(Math.max(Math.trunc(limite) || 1, 1), RELEVE_MAX);
  return prisma.seoDeploiement.findMany({ orderBy: { creeLe: "desc" }, take });
}
