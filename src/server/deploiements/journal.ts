/**
 * Journal des déploiements (P-obs-3a). Alimenté par `api/internal/deploy-notify`.
 *
 * - Écriture : `SEO_JOURNAL_DEPLOIEMENTS_ENABLED="true"` exact, sinon rien ne touche la base.
 * - Relevé : `SEO_DEPLOIEMENTS_RELEVE_ENABLED="true"` exact, sinon `null`.
 * Les deux sont ÉTEINTS par défaut, lus à l'exécution. Idempotent : `cle` unique ; au rejeu un succès remplace un échec (`update` = `succes: true` + `creeLe` remis à l'heure du succès), jamais l'inverse.
 * Au build GitHub Actions (base `stub.invalid`) : aucune écriture. Une panne de base ne lève jamais.
 */
import crypto from "node:crypto";
import type { PrismaClient } from "../../../prisma/generated/client";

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
  const ecrire = () =>
    prisma.seoDeploiement.upsert({
      where: { cle: cleDeploiement(e) },
      update: e.success ? { succes: true, creeLe: new Date() } : {},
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
  try {
    try {
      await ecrire();
    } catch (err) {
      // P2002 : deux écritures concurrentes sur la même clé ; la ligne existe maintenant, l'upsert passe en `update`.
      if ((err as { code?: unknown } | null)?.code !== "P2002") throw err;
      await ecrire();
    }
    return { issue: "fait" };
  } catch {
    // Sans donnée : ni SHA, ni message de la base.
    console.warn("[deploiements] écriture du journal impossible");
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

/** Une mise en ligne telle que le calendrier la lit (aucune donnée personnelle : SHA, date, numéros de PR). */
export interface DeploiementLu {
  readonly sha: string;
  readonly creeLe: Date;
  readonly prs: ReadonlyArray<number>;
}

function prsLues(v: unknown): number[] {
  return Array.isArray(v) ? v.filter((n): n is number => Number.isInteger(n) && n > 0) : [];
}

/**
 * Mises en ligne réussies sur [debut, fin[ (calendrier, P-mesure-1). Lecture seule, sans interrupteur.
 * Table absente (P2021), delegate absent ou panne : `{ lignes: [], illisible }` ; jamais d'exception.
 * `illisible` n'est vrai que pour une panne autre qu'une table absente.
 */
export async function lireDeploiementsEntre(
  prisma: Partial<Pick<PrismaClient, "seoDeploiement">>,
  debut: Date,
  fin: Date,
): Promise<{ lignes: DeploiementLu[]; illisible: boolean }> {
  if (!prisma.seoDeploiement) return { lignes: [], illisible: false };
  try {
    const l = await prisma.seoDeploiement.findMany({
      where: { succes: true, creeLe: { gte: debut, lt: fin } },
      select: { sha: true, creeLe: true, prs: true },
      orderBy: { creeLe: "asc" },
      take: RELEVE_MAX * 10,
    });
    return {
      lignes: l.map((x) => ({ sha: x.sha, creeLe: x.creeLe, prs: prsLues(x.prs) })),
      illisible: false,
    };
  } catch (err) {
    const absente = (err as { code?: unknown } | null)?.code === "P2021";
    return { lignes: [], illisible: !absente };
  }
}

export const CIBLE_RELEVE = "releve";
const SHA_VALIDE = /^[0-9a-f]{7,64}$/i;

/**
 * Filet : relève `x-axion-build-sha` d'une URL publique et l'inscrit au journal si l'interrupteur
 * d'écriture est allumé. Idempotent : la clé (sha + cible « releve », sans run) est la même à chaque
 * passage, donc un SHA déjà noté n'est jamais doublé (l'upsert ne fait que rafraîchir un succès).
 * Rien n'est branché (ni file ni planification) : fonction appelable, sans effet tant qu'on ne l'appelle pas.
 */
export async function releverShaEnLigne(
  prisma: Pick<PrismaClient, "seoDeploiement">,
  url: string,
  env: Env = process.env,
  chercher: (u: string, init: { method: string; redirect: "manual" }) => Promise<Response> = fetch,
): Promise<
  { issue: "saute"; motif: string } | { issue: "fait"; sha: string } | { issue: "erreur" }
> {
  if (!journalActif(env)) return { issue: "saute", motif: "interrupteur_eteint" };
  let sha: string | null = null;
  try {
    const r = await chercher(url, { method: "HEAD", redirect: "manual" });
    sha = r.headers.get("x-axion-build-sha")?.trim() ?? null;
  } catch {
    return { issue: "erreur" };
  }
  if (!sha || !SHA_VALIDE.test(sha)) return { issue: "saute", motif: "sha_absent" };
  const r = await enregistrerDeploiement(
    prisma,
    { sha: sha.toLowerCase(), success: true, cible: CIBLE_RELEVE },
    env,
  );
  return r.issue === "fait"
    ? { issue: "fait", sha: sha.toLowerCase() }
    : r.issue === "saute"
      ? r
      : { issue: "erreur" };
}
