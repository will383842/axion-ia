/**
 * Stockage des propositions de mise à jour d'articles (lot 22) — Redis, SANS migration, comme les
 * autres instantanés du pilotage. Un hash par semaine ISO : champ = slug, valeur = JSON de la
 * proposition. Expire après 35 jours. Une décision déjà prise n'est jamais écrasée.
 * Aucun texte d'article, aucune requête de recherche : un slug, un motif fixe, des nombres.
 */
import { semaineIso } from "../donnees/agregats";
import type {
  EtatProposition,
  PropositionMaj,
} from "../adaptateur/axion-server-content-gen-quality-source-opportunites";

export const PREFIXE_CLE_MAJ = "seo:maj-propositions:";
const TTL_SECONDES = 35 * 24 * 3600;
const SEMAINE_VALIDE = /^\d{4}-W\d{2}$/;

export interface RedisMaj {
  hsetnx(cle: string, champ: string, valeur: string): Promise<unknown>;
  hset(cle: string, champ: string, valeur: string): Promise<unknown>;
  hget(cle: string, champ: string): Promise<string | null>;
  hgetall(cle: string): Promise<Record<string, string>>;
  expire(cle: string, secondes: number): Promise<unknown>;
}

export const estSemaineValide = (s: unknown): s is string =>
  typeof s === "string" && SEMAINE_VALIDE.test(s);

const cle = (semaine: string): string => `${PREFIXE_CLE_MAJ}${semaine}`;

function lire(brut: string | null | undefined): PropositionMaj | null {
  if (!brut) return null;
  try {
    const p = JSON.parse(brut) as Partial<PropositionMaj>;
    if (typeof p.slug !== "string" || typeof p.semaine !== "string") return null;
    if (p.etat !== "a_valider" && p.etat !== "validee" && p.etat !== "rejetee") return null;
    return p as PropositionMaj;
  } catch {
    return null;
  }
}

export async function enregistrer(redis: RedisMaj, p: PropositionMaj): Promise<void> {
  await redis.hsetnx(cle(p.semaine), p.slug, JSON.stringify(p));
  await redis.expire(cle(p.semaine), TTL_SECONDES);
}

export async function lireDeLaSemaine(redis: RedisMaj, semaine: string): Promise<PropositionMaj[]> {
  const tout = await redis.hgetall(cle(semaine));
  return Object.values(tout)
    .map(lire)
    .filter((p): p is PropositionMaj => p !== null);
}

export async function lireAValider(
  redis: RedisMaj,
  semaines: ReadonlyArray<string>,
): Promise<PropositionMaj[]> {
  const out: PropositionMaj[] = [];
  for (const s of semaines) {
    for (const p of await lireDeLaSemaine(redis, s)) if (p.etat === "a_valider") out.push(p);
  }
  return out.sort((a, b) => b.gainClics - a.gainClics);
}

/** Deux envois à moins d'une minute : un double clic. */
const DOUBLE_CLIC_MS = 60_000;

export type IssueDecision = "ok" | "introuvable" | "deja_traitee";

export async function decider(
  redis: RedisMaj,
  semaine: string,
  slug: string,
  etat: Exclude<EtatProposition, "a_valider">,
  maintenant: Date = new Date(),
): Promise<IssueDecision> {
  const p = lire(await redis.hget(cle(semaine), slug)) as
    (PropositionMaj & { readonly decideeLe?: string }) | null;
  if (!p) return "introuvable";
  if (p.etat !== "a_valider") {
    // Second envoi d'un double clic : la même décision vient d'être prise, on rend son résultat.
    const depuis = maintenant.getTime() - Date.parse(p.decideeLe ?? "");
    return p.etat === etat && depuis >= 0 && depuis < DOUBLE_CLIC_MS ? "ok" : "deja_traitee";
  }
  const decidee = { ...p, etat, decideeLe: maintenant.toISOString() };
  await redis.hset(cle(semaine), slug, JSON.stringify(decidee));
  return "ok";
}

/** Rend « à valider » une proposition validée dont la tâche n'a pas pu être posée : rien n'est perdu. */
export async function remettreAValider(
  redis: RedisMaj,
  semaine: string,
  slug: string,
): Promise<void> {
  const p = lire(await redis.hget(cle(semaine), slug));
  if (p?.etat !== "validee") return;
  await redis.hset(cle(semaine), slug, JSON.stringify({ ...p, etat: "a_valider" }));
}

/** Les `n` dernières semaines ISO, la courante d'abord. */
export function semainesRecentes(maintenant: Date, n: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    const jour = new Date(maintenant.getTime() - i * 7 * 24 * 3600 * 1000);
    out.push(semaineIso(jour.toISOString().slice(0, 10)).cle);
  }
  return out;
}
