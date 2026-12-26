/**
 * Stockage des propositions de mise à jour d'articles (lot 22) — Redis, SANS migration, comme les
 * autres instantanés du pilotage. Un hash par semaine ISO : champ = slug, valeur = JSON de la
 * proposition. Gardé 19 semaines, le temps des pauses (`articlesEnPauseMaj`). Une décision déjà
 * prise n'est jamais écrasée.
 * Aucun texte d'article, aucune requête de recherche : un slug, un motif fixe, des nombres.
 */
import { JOURS_PAUSE_EXPIRATION, JOURS_PAUSE_REFUS } from "../actions/proposer";
import { semaineIso } from "../donnees/agregats";
import type {
  EtatProposition,
  PropositionMaj,
} from "../adaptateur/axion-server-content-gen-quality-source-opportunites";

export const PREFIXE_CLE_MAJ = "seo:maj-propositions:";
const MS_JOUR = 24 * 3600 * 1000;
/** Semaines où une proposition reste à l'écran, à valider ; ensuite elle a expiré. */
export const SEMAINES_A_L_ECRAN = 4;
/** Un refus peut venir la 4e semaine, puis compte 90 jours : 28 + 90 = 118 jours, 17 semaines entamées. */
const SEMAINES_GARDEES = 19;
const TTL_SECONDES = SEMAINES_GARDEES * 7 * 24 * 3600;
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

export type IssueDecision = "ok" | "introuvable" | "deja_traitee";

export async function decider(
  redis: RedisMaj,
  semaine: string,
  slug: string,
  etat: Exclude<EtatProposition, "a_valider">,
  maintenant: Date = new Date(),
): Promise<IssueDecision> {
  const p = lire(await redis.hget(cle(semaine), slug));
  if (!p) return "introuvable";
  if (p.etat !== "a_valider") return "deja_traitee";
  // La date du refus ouvre la pause de 90 jours.
  const date = etat === "rejetee" ? { decideeLe: maintenant.toISOString() } : {};
  await redis.hset(cle(semaine), slug, JSON.stringify({ ...p, etat, ...date }));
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

const dernieresSemaines = (maintenant: Date, n: number) =>
  Array.from({ length: n }, (_, i) =>
    semaineIso(new Date(maintenant.getTime() - i * 7 * MS_JOUR).toISOString().slice(0, 10)),
  );

/** Les `n` dernières semaines ISO, la courante d'abord. */
export const semainesRecentes = (maintenant: Date, n: number): string[] =>
  dernieresSemaines(maintenant, n).map((s) => s.cle);

/**
 * Articles à ne pas proposer de nouveau : encore à valider, expirés (sortis de l'écran) depuis moins
 * de 28 jours, ou refusés depuis moins de 90. Un refus sans date (d'avant cette règle) compte depuis
 * le lundi de sa semaine.
 */
export async function articlesEnPauseMaj(redis: RedisMaj, maintenant: Date): Promise<Set<string>> {
  const out = new Set<string>();
  for (const s of dernieresSemaines(maintenant, SEMAINES_GARDEES)) {
    const lundi = Date.parse(s.debut);
    for (const p of await lireDeLaSemaine(redis, s.cle)) {
      if (p.etat === "validee") continue;
      const refus = Date.parse(p.decideeLe ?? "");
      const fin =
        p.etat === "rejetee"
          ? (Number.isFinite(refus) ? refus : lundi) + JOURS_PAUSE_REFUS * MS_JOUR
          : lundi + (SEMAINES_A_L_ECRAN * 7 + JOURS_PAUSE_EXPIRATION) * MS_JOUR;
      if (maintenant.getTime() < fin) out.add(p.slug);
    }
  }
  return out;
}
