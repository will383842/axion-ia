/**
 * Actualités archivées : ce qui reste à dire aux moteurs et à purger du cache.
 *
 * Une actualité n'est signalée qu'une fois, à son archivage. Un refus, une mise en file ratée ou une purge en
 * échec était donc perdu pour toujours (relecture du 25/12/2026). On garde ici, dans Redis, ce qui n'a pas
 * encore réussi ; le passage quotidien le rejoue, et lui seul : une ligne réussie est retirée.
 *
 * Bornes : `ESSAIS_MAX` échecs par moteur et par purge, `AGE_MAX_MS` en tout. Un quota Bing épuisé fait
 * attendre sans compter d'échec. Redis en panne : rien ne lève, rien n'attend plus de `DELAI_MS` ; le repère
 * (date du dernier archivage pris en compte) n'avance pas, et le passage suivant relit la base depuis lui.
 */
const CLE_SIGNAUX = "actualites:rattrapage:signaux";
const CLE_PURGES = "actualites:rattrapage:purges";
const CLE_REPERE = "actualites:rattrapage:repere";
const DELAI_MS = 2_000;
export const ESSAIS_MAX = 5;
export const AGE_MAX_MS = 30 * 86_400_000;
const GARDE_SEC = 40 * 86_400;

/** Nombre d'échecs par moteur ; `null` = plus rien à faire de ce côté (accepté, ou abandonné). */
export interface Signal {
  readonly id: string;
  readonly slug: string;
  readonly depuis: number;
  readonly bing: number | null;
  readonly indexnow: number | null;
}
interface Purge {
  readonly depuis: number;
  readonly essais: number;
}

/** Résultat d'une opération Redis, ou `null` si elle échoue ou tarde. Ne lève jamais. */
async function tenter<T>(
  operation: (redis: typeof import("@/lib/redis").redis) => Promise<T>,
): Promise<{ readonly valeur: T } | null> {
  let minuterie: ReturnType<typeof setTimeout> | undefined;
  try {
    const faire = async () => {
      const { redis } = await import("@/lib/redis");
      return { valeur: await operation(redis) };
    };
    return await Promise.race([
      faire(),
      new Promise<null>((ok) => {
        minuterie = setTimeout(() => ok(null), DELAI_MS);
      }),
    ]);
  } catch {
    return null;
  } finally {
    clearTimeout(minuterie);
  }
}

const compteur = (v: unknown): v is number | null =>
  v === null || (typeof v === "number" && Number.isInteger(v) && v >= 0);

function decoder<T>(brut: string | null | undefined, valide: (v: Partial<T>) => boolean): T | null {
  try {
    const v = JSON.parse(brut ?? "null") as Partial<T> | null;
    return v && typeof v === "object" && valide(v) ? (v as T) : null;
  } catch {
    return null;
  }
}
const decoderSignal = (brut: string | null | undefined): Signal | null =>
  decoder<Signal>(
    brut,
    (v) =>
      typeof v.id === "string" &&
      typeof v.slug === "string" &&
      typeof v.depuis === "number" &&
      compteur(v.bing) &&
      compteur(v.indexnow),
  );
const decoderPurge = (brut: string | null | undefined): Purge | null =>
  decoder<Purge>(brut, (v) => typeof v.depuis === "number" && typeof v.essais === "number");

/** Date du dernier archivage pris en compte. Absente (premier passage) : posée à `initial`. `null` = illisible. */
export async function lireRepere(initial: () => Promise<Date>): Promise<Date | null> {
  const lu = await tenter((redis) => redis.get(CLE_REPERE));
  if (!lu) return null;
  const date = new Date(lu.valeur ?? "");
  if (!Number.isNaN(date.getTime())) return date;
  const depart = await initial();
  return (await poserRepere(depart)) ? depart : null;
}

export async function poserRepere(date: Date): Promise<boolean> {
  return (await tenter((redis) => redis.set(CLE_REPERE, date.toISOString()))) !== null;
}

/** Inscrit ce qui reste à faire, sans toucher aux lignes déjà là. Faux si une seule écriture a échoué. */
export async function inscrire(
  signaux: ReadonlyArray<{ readonly url: string; readonly id: string; readonly slug: string }>,
  chemins: ReadonlyArray<string>,
  maintenant: number = Date.now(),
): Promise<boolean> {
  const fait = await tenter(async (redis) => {
    await Promise.all([
      ...signaux.map(({ url, id, slug }) => {
        const ligne: Signal = { id, slug, depuis: maintenant, bing: 0, indexnow: 0 };
        return redis.hsetnx(CLE_SIGNAUX, url, JSON.stringify(ligne));
      }),
      ...chemins.map((chemin) => {
        const ligne: Purge = { depuis: maintenant, essais: 0 };
        return redis.hsetnx(CLE_PURGES, chemin, JSON.stringify(ligne));
      }),
    ]);
    await Promise.all([redis.expire(CLE_SIGNAUX, GARDE_SEC), redis.expire(CLE_PURGES, GARDE_SEC)]);
  });
  return fait !== null;
}

/** Lit une liste et retire les lignes illisibles ou trop vieilles. `null` = Redis illisible. */
async function lireListe<T extends { readonly depuis: number }>(
  cle: string,
  decoderLigne: (brut: string) => T | null,
  maintenant: number,
): Promise<Map<string, T> | null> {
  const lu = await tenter((redis) => redis.hgetall(cle));
  if (!lu) return null;
  const gardees: Array<[string, T]> = [];
  const retirees: string[] = [];
  for (const [champ, brut] of Object.entries(lu.valeur ?? {})) {
    const ligne = decoderLigne(brut);
    if (ligne && maintenant - ligne.depuis <= AGE_MAX_MS) gardees.push([champ, ligne]);
    else retirees.push(champ);
  }
  if (retirees.length > 0) {
    console.warn(`[news-lifecycle] rattrapage : ${retirees.length} ligne(s) abandonnée(s), âge`);
    await tenter((redis) => redis.hdel(cle, ...retirees));
  }
  return new Map(gardees.sort((a, b) => a[1].depuis - b[1].depuis));
}

/** Signalements restants, du plus ancien au plus récent. */
export const lireSignaux = (maintenant: number = Date.now()) =>
  lireListe(CLE_SIGNAUX, decoderSignal, maintenant);
export const lirePurges = (maintenant: number = Date.now()) =>
  lireListe(CLE_PURGES, decoderPurge, maintenant);

export async function noterPurge(
  chemins: ReadonlyArray<string>,
  reussie: boolean,
  connues: ReadonlyMap<string, Purge> | null,
): Promise<void> {
  if (chemins.length === 0) return;
  await tenter(async (redis) => {
    if (reussie) return void (await redis.hdel(CLE_PURGES, ...chemins));
    await Promise.all(
      chemins.map((chemin) => {
        const avant = connues?.get(chemin);
        if (!avant) return null;
        const essais = avant.essais + 1;
        if (essais < ESSAIS_MAX)
          return redis.hset(CLE_PURGES, chemin, JSON.stringify({ ...avant, essais }));
        console.error(`[news-lifecycle] purge de cache abandonnée après ${essais} échecs`);
        return redis.hdel(CLE_PURGES, chemin);
      }),
    );
  });
}

/** Ce qui reste à faire pour une adresse ; `null` = non suivie (ou Redis illisible) : on envoie comme avant. */
export async function lireSignal(url: string): Promise<Signal | null> {
  const lu = await tenter((redis) => redis.hget(CLE_SIGNAUX, url));
  return decoderSignal(lu?.valeur);
}

/** `attente` = quota épuisé, sans échec compté. `sans-objet` = moteur non configuré ou déjà servi. */
export type Reponse = "acceptee" | "refusee" | "attente" | "sans-objet";

/** Réponse de Bing, lue seule : que Yandex accepte n'y change rien. */
export function reponseBing(
  bing: {
    readonly configured: boolean;
    readonly failed: number;
    readonly echecs: ReadonlyArray<{ readonly statut: number | null; readonly detail: string }>;
  } | null,
): Reponse {
  if (!bing) return "refusee";
  if (!bing.configured) return "sans-objet";
  if (bing.failed === 0) return "acceptee";
  return bing.echecs.some((e) => e.statut === 429 || /quota/i.test(e.detail))
    ? "attente"
    : "refusee";
}

/**
 * Range les réponses des moteurs. `dernierEssai` faux : la tâche va être relancée d'elle-même, un refus n'est
 * pas encore compté.
 */
export async function noterReponses(
  url: string,
  avant: Signal,
  reponses: { readonly bing: Reponse; readonly indexnow: Reponse },
  dernierEssai: boolean,
): Promise<void> {
  const suite = (moteur: "bing" | "indexnow"): number | null => {
    const echecs = avant[moteur];
    const reponse = reponses[moteur];
    if (echecs === null || reponse === "acceptee" || reponse === "sans-objet") return null;
    if (reponse === "attente" || !dernierEssai) return echecs;
    if (echecs + 1 < ESSAIS_MAX) return echecs + 1;
    console.error(`[news-lifecycle] signalement ${moteur} abandonné après ${ESSAIS_MAX} échecs`);
    return null;
  };
  const apres: Signal = { ...avant, bing: suite("bing"), indexnow: suite("indexnow") };
  await tenter((redis) =>
    apres.bing === null && apres.indexnow === null
      ? redis.hdel(CLE_SIGNAUX, url)
      : redis.hset(CLE_SIGNAUX, url, JSON.stringify(apres)),
  );
}

/**
 * Combien d'anciens signalements rejouer vers Bing aujourd'hui : la moitié de ce que laissent les archivages du
 * jour, pour ne pas prendre tout le quota des publications. Quota illisible : pas de limite, Bing tranche.
 */
export function placePourRattrapage(
  quota: { readonly dailyQuota: number | null; readonly monthlyQuota: number | null } | null,
  nouveaux: number,
): number {
  const restants = [quota?.dailyQuota, quota?.monthlyQuota].filter((n) => typeof n === "number");
  if (restants.length === 0) return Number.POSITIVE_INFINITY;
  return Math.ceil(Math.max(0, Math.min(...restants) - nouveaux) / 2);
}
