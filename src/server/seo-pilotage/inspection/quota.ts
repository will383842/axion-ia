/**
 * Quota d'inspection d'URL PARTAGÉ (P5, P-gsc-7). Google accorde 2 000 inspections par jour et par
 * propriété, et 600 par minute. UN compteur Redis par propriété et par jour du Pacifique
 * (`gsc:inspection:quota:<propriete>:<jour>`, un hash : un champ par usage). Répartition :
 * suivi 150, vérificateur 200, enrichis 100, diagnostic 150, rotation 1 000 (dont hors liste 300 quand
 * son interrupteur est allumé, et 50 pour l'échantillon par famille), manuel 200, réserve 200. La réserve n'est JAMAIS prise automatiquement.
 *
 * Bascule : l'ancienne clé `gsc:inspection:quota:<jour>` (sans propriété) est additionnée par le script
 * Lua à la nouvelle, pour le décompte par usage comme pour la somme ; seules les écritures vont à la nouvelle.
 *
 * La réservation est ATOMIQUE (script Lua) : deux workers ne peuvent pas dépasser le plafond.
 * Module sans I/O direct : le magasin est injecté.
 */

import { estProprieteActuelle } from "../adaptateur/propriete";
export const CLE_QUOTA_PREFIXE = "gsc:inspection:quota:";
export const PLAFOND_JOUR = 2000;
/** Propriété par défaut (nom d'hôte du site, public). */
export const PROPRIETE_PAR_DEFAUT = "axion-ia.com";
export const QUOTA_PAR_USAGE = {
  suivi: 150,
  verificateur: 200,
  enrichis: 100,
  diagnostic: 150,
  rotation: 1000,
  hors_liste: 300,
  /** P-dc-7 : échantillon stratifié par famille d'URL (≈ 350 par semaine). */
  familles: 50,
  manuel: 200,
  reserve: 200,
} as const;
export type UsageQuota = keyof typeof QUOTA_PAR_USAGE;
/** Usages que le code prend tout seul : tous sauf la réserve. */
export type UsageAutomatique = Exclude<UsageQuota, "reserve">;

/**
 * Plafond de la somme des prises AUTOMATIQUES : 2 000 moins la réserve. `hors_liste` est une part de
 * la rotation : allumé, la rotation cède sa part (`partRotation`), la somme des plafonds reste 1 800.
 */
export const PLAFOND_AUTOMATIQUE = PLAFOND_JOUR - QUOTA_PAR_USAGE.reserve;

/**
 * Part réellement accordée à la rotation : 1 000, ou 700 quand l'inspection hors liste est allumée
 * (ses 300 sont prises sur la rotation, jamais sur un autre usage). Le plafond total reste vérifié dans
 * le script Lua sur la somme de TOUS les champs.
 */
export function partRotation(horsListeActif: boolean, famillesActif = false): number {
  return (
    QUOTA_PAR_USAGE.rotation -
    (horsListeActif ? QUOTA_PAR_USAGE.hors_liste : 0) -
    (famillesActif ? QUOTA_PAR_USAGE.familles : 0)
  );
}

export interface OptionsReservation {
  /** Interrupteur « hors liste » allumé : la rotation cède 300. */
  readonly horsListeActif?: boolean;
  /** Échantillon par famille (P-dc-7) allumé : la rotation cède 50. */
  readonly famillesActif?: boolean;
  /** Propriété Search Console ; défaut : le site. */
  readonly propriete?: string;
  /** Environnement lu pour reconnaître la propriété du site. Défaut : `process.env`. */
  readonly env?: Readonly<Record<string, string | undefined>>;
}
/** 600 par minute chez Google ; on reste à la moitié (5 appels par seconde). */
export const DEBIT_MAX_PAR_MINUTE = 300;
export const INTERVALLE_MIN_MS = Math.ceil(60_000 / DEBIT_MAX_PAR_MINUTE);

const FORMAT_PACIFIQUE = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Los_Angeles",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Le quota de Google se remet à zéro à minuit, heure du Pacifique. */
export function jourPacifique(date: Date): string {
  return FORMAT_PACIFIQUE.format(date);
}

/** Clé du jour pour une propriété (nouvelle forme). */
export function cleQuota(jour: string, propriete: string = PROPRIETE_PAR_DEFAUT): string {
  return `${CLE_QUOTA_PREFIXE}${propriete}:${jour}`;
}

/** Ancienne clé, sans propriété : lue (additionnée) le temps de la bascule, jamais écrite. */
export function cleQuotaAncienne(jour: string): string {
  return `${CLE_QUOTA_PREFIXE}${jour}`;
}

export interface MagasinQuota {
  /** Réserve jusqu'à `n` appels pour `usage` ; rend le nombre accordé (0 au plafond). */
  reserver(
    cle: string,
    usage: UsageQuota,
    n: number,
    plafondUsage: number,
    plafondTotal: number,
    cleAncienne?: string,
  ): Promise<number>;
  /** Lit les compteurs (champ → compte) de une ou plusieurs clés, additionnés. */
  lire?(cles: readonly string[]): Promise<Record<string, number>>;
}

function clesDuJour(
  maintenant: Date,
  propriete?: string,
  env: Readonly<Record<string, string | undefined>> = process.env,
): { cle: string; ancienne: string | undefined } {
  const jour = jourPacifique(maintenant);
  // L'ancienne clé sans propriété appartient au site : une autre propriété ne l'additionne pas.
  // Demandée par son adresse (`GSC_PROPERTY_URL`), la propriété du site garde son compteur unique.
  const duSite = propriete === PROPRIETE_PAR_DEFAUT || estProprieteActuelle(propriete, env);
  // Même normalisation que les autres clés : un `sc-domain` en capitales n'ouvre pas un 2e quota.
  const autre = /^sc-domain:/i.test(propriete ?? "") ? propriete?.toLowerCase() : propriete;
  return {
    cle: cleQuota(jour, duSite ? PROPRIETE_PAR_DEFAUT : autre),
    ancienne: duSite ? cleQuotaAncienne(jour) : undefined,
  };
}

export async function reserverInspections(
  magasin: MagasinQuota,
  usage: UsageAutomatique,
  n: number,
  maintenant: Date,
  options: OptionsReservation = {},
): Promise<number> {
  // La réserve n'est jamais prise automatiquement (aussi pour un appelant non typé).
  if ((usage as UsageQuota) === "reserve") return 0;
  const demande = Math.floor(n);
  if (!(demande > 0)) return 0;
  // Exploitation : allumer `SEO_INSPECTION_HORS_LISTE_ENABLED` de préférence AVANT 07 h 00 (Paris). Allumé en
  // cours de journée après que la rotation a pris 1 000, le hors liste prend 300 (le total reste ≤ 1 800).
  const { cle, ancienne } = clesDuJour(maintenant, options.propriete, options.env);
  return magasin.reserver(
    cle,
    usage,
    demande,
    usage === "rotation"
      ? partRotation(options.horsListeActif === true, options.famillesActif === true)
      : QUOTA_PAR_USAGE[usage],
    PLAFOND_AUTOMATIQUE,
    ancienne,
  );
}

/**
 * Suivi après publication (existant) : il passe par le MÊME compteur que la rotation. `max` est
 * le plafond que l'appelant s'était fixé ; il ne peut pas dépasser la part du suivi (150).
 */
export async function reserverSuivi(
  magasin: MagasinQuota,
  n: number,
  max: number,
  maintenant: Date,
  propriete?: string,
  env?: Readonly<Record<string, string | undefined>>,
): Promise<number> {
  const demande = Math.floor(n);
  if (!(demande > 0)) return 0;
  const { cle, ancienne } = clesDuJour(maintenant, propriete, env);
  return magasin.reserver(
    cle,
    "suivi",
    demande,
    Math.min(Math.max(0, Math.floor(max)), QUOTA_PAR_USAGE.suivi),
    PLAFOND_AUTOMATIQUE,
    ancienne,
  );
}

export interface ConsommationUsage {
  readonly usage: UsageQuota;
  readonly plafond: number;
  readonly consomme: number;
  readonly reste: number;
}

/**
 * Lecture « consommation par usage » du jour (nouvelle + ancienne clé additionnées).
 * `null` = le magasin ne sait pas lire : jamais un faux zéro.
 */
export async function consommationParUsage(
  magasin: MagasinQuota,
  maintenant: Date,
  options: OptionsReservation = {},
): Promise<ConsommationUsage[] | null> {
  if (!magasin.lire) return null;
  const { cle, ancienne } = clesDuJour(maintenant, options.propriete, options.env);
  const h = await magasin.lire(ancienne ? [cle, ancienne] : [cle]);
  return (Object.keys(QUOTA_PAR_USAGE) as UsageQuota[]).map((usage) => {
    const plafond =
      usage === "rotation"
        ? partRotation(options.horsListeActif === true, options.famillesActif === true)
        : QUOTA_PAR_USAGE[usage];
    const consomme = Math.max(0, Math.floor(h[usage] ?? 0));
    return { usage, plafond, consomme, reste: Math.max(0, plafond - consomme) };
  });
}

const SCRIPT_RESERVER = `
local total = 0
local deja = 0
for k = 1, 2 do
  if KEYS[k] then
    local h = redis.call('HGETALL', KEYS[k])
    for i = 1, #h, 2 do
      local v = tonumber(h[i + 1]) or 0
      total = total + v
      if h[i] == ARGV[1] then deja = deja + v end
    end
  end
end
local n = tonumber(ARGV[2])
local accorde = math.min(n, tonumber(ARGV[3]) - deja, tonumber(ARGV[4]) - total)
if accorde < 0 then accorde = 0 end
if accorde > 0 then
  redis.call('HINCRBY', KEYS[1], ARGV[1], accorde)
  redis.call('EXPIRE', KEYS[1], 172800)
end
return accorde
`;

interface RedisEval {
  eval(script: string, numKeys: number, ...args: Array<string | number>): Promise<unknown>;
  hgetall?(cle: string): Promise<Record<string, string>>;
}

export function magasinQuotaRedis(redis: RedisEval): MagasinQuota {
  return {
    reserver: async (cle, usage, n, plafondUsage, plafondTotal, cleAncienne) => {
      const cles = cleAncienne ? [cle, cleAncienne] : [cle];
      const r = await redis.eval(
        SCRIPT_RESERVER,
        cles.length,
        ...cles,
        usage,
        n,
        plafondUsage,
        plafondTotal,
      );
      return Number(r) || 0;
    },
    lire: async (cles) => {
      const somme: Record<string, number> = {};
      for (const cle of cles) {
        const h = (await redis.hgetall?.(cle)) ?? {};
        for (const [champ, v] of Object.entries(h)) {
          somme[champ] = (somme[champ] ?? 0) + (Number(v) || 0);
        }
      }
      return somme;
    },
  };
}
