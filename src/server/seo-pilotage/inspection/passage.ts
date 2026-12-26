/**
 * Le passage du jour de la tâche `inspection`, tenu HORS du job BullMQ (558).
 *
 * Un passage peut être coupé plusieurs fois (chaque mise en ligne redémarre le worker) et continue alors
 * dans un autre job (« suite »), ou dans le même, rejoué après une coupure brutale. Ce hash Redis dit
 * quand il a commencé, combien de pages il a contrôlées et combien d'appels il a pris : la suite
 * continue le même compte, et l'écran peut dire « en cours depuis… ».
 *
 * Les pages déjà contrôlées ne sont PAS listées ici : `gsc:inspection:derniere` les écarte déjà du choix.
 * Rien d'autre que des dates, des nombres et un identifiant de job.
 */
export const CLE_PASSAGE_INSPECTION = "seo:passage:inspection";
/** Au-delà, un passage resté ouvert est abandonné : la suite en ouvre un nouveau. */
export const AGE_MAX_PASSAGE_MS = 20 * 3_600_000;
/**
 * Départs au plus pour UN passage. Les coupures avec progrès ne comptent pas pour BullMQ
 * (`SEUIL_PROGRES`) ; cette borne-ci arrête un worker qui plante sans fin en avançant un peu.
 */
export const DEPARTS_MAX_PASSAGE = 25;
/**
 * Pages contrôlées depuis le départ qui prouvent que le passage avance. Une page qui fait planter le
 * worker est reprise en tête, seule (départ prudent de la rotation) : elle n'atteint jamais ce seuil.
 */
export const SEUIL_PROGRES = 10;

export interface RedisPassage {
  hgetall(cle: string): Promise<Record<string, string>>;
  hset(cle: string, champ: string, valeur: string): Promise<unknown>;
  hincrby(cle: string, champ: string, n: number): Promise<number>;
  del(cle: string): Promise<unknown>;
}

export interface PassageInspection {
  readonly debut: number;
  readonly job: string;
  readonly departs: number;
  /** Appels à Google déjà pris par ce passage (page refusée puis réessayée : deux appels). */
  readonly appels: number;
  readonly pages: number;
  /** Allé au bout (liste finie ou quota du jour utilisé). */
  readonly fini: boolean;
}

const entier = (v: string | undefined): number => {
  const n = Number(v);
  return Number.isInteger(n) && n >= 0 ? n : 0;
};

/** Hash illisible ou absent = `null`, jamais un passage inventé. */
export function lirePassage(
  h: Readonly<Record<string, string>> | null | undefined,
): PassageInspection | null {
  const debut = entier(h?.["debut"]);
  if (!h || debut === 0) return null;
  return {
    debut,
    job: h["job"] ?? "",
    departs: entier(h["departs"]),
    appels: entier(h["appels"]),
    pages: entier(h["pages"]),
    fini: h["fini"] === "1",
  };
}

/** Identifiant posé par le worker sur la suite d'une tâche coupée. */
export const estSuite = (jobId: string | null | undefined): boolean =>
  /-suite-\d+$/.test(jobId ?? "");

/** Reprend le passage ouvert (suite, ou même job rejoué) ou en ouvre un. Compte ce départ. */
export async function ouvrirPassage(
  redis: RedisPassage,
  jobId: string,
  maintenant: Date,
): Promise<PassageInspection> {
  const p = lirePassage(await redis.hgetall(CLE_PASSAGE_INSPECTION));
  if (
    p &&
    maintenant.getTime() - p.debut < AGE_MAX_PASSAGE_MS &&
    (estSuite(jobId) || (jobId !== "" && p.job === jobId))
  ) {
    return { ...p, departs: await redis.hincrby(CLE_PASSAGE_INSPECTION, "departs", 1) };
  }
  await redis.del(CLE_PASSAGE_INSPECTION);
  await redis.hset(CLE_PASSAGE_INSPECTION, "job", jobId);
  await redis.hset(CLE_PASSAGE_INSPECTION, "departs", "1");
  // En dernier : sans `debut`, le hash ne se lit pas.
  await redis.hset(CLE_PASSAGE_INSPECTION, "debut", String(maintenant.getTime()));
  return { debut: maintenant.getTime(), job: jobId, departs: 1, appels: 0, pages: 0, fini: false };
}
