/**
 * Compteur des envois à l'API Bing directe, par jour (UTC, comme le quota de Bing) et par expéditeur.
 *
 * Bing ne dit que le quota RESTANT, pas qui l'a consommé. On garde ici, dans Redis, un nombre et une date
 * par expéditeur : jamais une adresse, un identifiant de contenu ni la clé. Gardé 14 jours.
 * Ne compte que le site et le worker : le passage quotidien tourne sur GitHub, sans Redis (son nombre est
 * dans le résumé de son run). Ne lève jamais et ne retient pas l'envoi : une panne perd un compte, rien d'autre.
 */
const PREFIXE = "bing:envois:";
const GARDE_SEC = 14 * 86_400;
const DELAI_MS = 2_000;
export const JOURS_ENVOIS_BING = 7;

/** Précisions admises après « : ». Toute autre (identifiant, adresse…) est retirée. */
const ORIGINES: ReadonlySet<string> = new Set(["content-gen", "manual", "cron", "tier-promote"]);
const NOM = /^[a-z][a-z0-9-]{0,39}$/;

export function expediteurBing(contexte: string): string {
  const [nom = "", origine = ""] = contexte.split(":");
  if (!NOM.test(nom) || nom.startsWith("http")) return "autre";
  return ORIGINES.has(origine) ? `${nom}/${origine}` : nom;
}

const cleDuJour = (d: Date): string => `${PREFIXE}${d.toISOString().slice(0, 10)}`;

export async function noterEnvoiBing(
  contexte: string,
  acceptees: number,
  refusees: number,
  maintenant: Date = new Date(),
  delaiMs: number = DELAI_MS,
): Promise<void> {
  if (!process.env["REDIS_URL"]) return;
  const ecrire = async () => {
    const { redis } = await import("@/lib/redis");
    const cle = cleDuJour(maintenant);
    const nom = expediteurBing(contexte);
    if (acceptees > 0) await redis.hincrby(cle, `${nom}|acceptees`, acceptees);
    if (refusees > 0) await redis.hincrby(cle, `${nom}|refusees`, refusees);
    await redis.expire(cle, GARDE_SEC);
  };
  let minuterie: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      ecrire(),
      new Promise<void>((ok) => {
        minuterie = setTimeout(ok, delaiMs);
      }),
    ]);
  } catch {
    console.warn("[bing-submit] compteur d'envois non écrit (Redis indisponible)");
  } finally {
    clearTimeout(minuterie);
  }
}

export interface EnvoiBing {
  readonly jour: string;
  readonly expediteur: string;
  readonly acceptees: number;
  readonly refusees: number;
}

/** Les sept derniers jours, du plus récent au plus ancien. Redis illisible : `null`, jamais une liste vide. */
export async function lireEnvoisBing(
  redis: { hgetall(cle: string): Promise<Record<string, string> | null> },
  maintenant: Date = new Date(),
): Promise<ReadonlyArray<EnvoiBing> | null> {
  try {
    const jours = Array.from(
      { length: JOURS_ENVOIS_BING },
      (_, i) => new Date(maintenant.getTime() - i * 86_400_000),
    );
    const lus = await Promise.all(jours.map((j) => redis.hgetall(cleDuJour(j))));
    return lus.flatMap((champs, i) => {
      const jour = jours[i]!.toISOString().slice(0, 10);
      const parNom = new Map<string, { acceptees: number; refusees: number }>();
      for (const [champ, brut] of Object.entries(champs ?? {})) {
        const m = /^([a-z][a-z0-9-]*(?:\/[a-z-]+)?)\|(acceptees|refusees)$/.exec(champ);
        const n = Number(brut);
        if (!m || !Number.isInteger(n) || n <= 0) continue;
        const total = parNom.get(m[1]!) ?? { acceptees: 0, refusees: 0 };
        total[m[2] as "acceptees" | "refusees"] = n;
        parNom.set(m[1]!, total);
      }
      return [...parNom]
        .map(([expediteur, t]) => ({ jour, expediteur, ...t }))
        .sort((a, b) => b.acceptees - a.acceptees || a.expediteur.localeCompare(b.expediteur));
    });
  } catch {
    return null;
  }
}
