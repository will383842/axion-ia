/**
 * K8 (V2-6 b) : dates de modification RÉELLES dans les plans du site. `SeoPageEmpreinte.modifieeLe` (relevé
 * chaque nuit par le worker : le texte principal a changé, changement confirmé) remplace la date actuelle.
 *
 * ÉTEINT PAR DÉFAUT : sans `SITEMAP_LASTMOD_REEL_ENABLED="true"` (site), rien n'est lu et chaque plan est
 * inchangé. Build `stub.invalid`, table absente, panne, page inconnue ou date future : date actuelle.
 * Le drapeau est lu à l'EXÉCUTION : un plan pré-rendu au build prend les dates réelles à sa première
 * régénération (24 h au plus).
 */
import type { MetadataRoute } from "next";
import { prisma } from "@/lib/prisma";

/** Chemins par requête (un plan peut en compter 45 000 ; Postgres borne le nombre de paramètres). */
export const TAILLE_LOT_LECTURE = 5_000;

/**
 * Accueil du blog : sa liste « Derniers articles » est exclue de l'empreinte (bloc tournant), donc une
 * parution ne change pas la date relevée. La plus récente des deux dates est servie (le repli est la date du
 * dernier article paru).
 */
const LISTES_HORS_EMPREINTE: ReadonlySet<string> = new Set(["/fr/blog"]);

type Env = Readonly<Record<string, string | undefined>>;

/** Date réelle de la page, sinon `repli` tel quel. */
export type LastmodPour = <T>(url: string, repli: T) => T | Date;

const REPLI_SEUL: LastmodPour = (_url, repli) => repli;

export function lastmodReelActif(env: Env = process.env): boolean {
  return env["SITEMAP_LASTMOD_REEL_ENABLED"] === "true";
}

/** Clé de la table : même forme que le relevé (`coherence-plan/tache.ts`). `null` si l'adresse est illisible. */
export function cheminDuPlan(url: string): string | null {
  try {
    const u = new URL(url);
    return `${u.pathname}${u.search}`.slice(0, 1000);
  } catch {
    return null;
  }
}

/** Valeur d'un `<lastmod>` : une chaîne sort telle quelle. */
export function texteLastmod(v: Date | string): string {
  return v instanceof Date ? v.toISOString() : v;
}

/** Lit les dates des adresses d'UN plan. Ne lève jamais ; une panne rend le repli pour tout le plan. */
export async function lecteurLastmod(
  urls: ReadonlyArray<string>,
  o: { readonly env?: Env; readonly maintenant?: Date } = {},
): Promise<LastmodPour> {
  const env = o.env ?? process.env;
  if (!lastmodReelActif(env) || env["DATABASE_URL"]?.includes("stub.invalid")) return REPLI_SEUL;
  const maintenant = (o.maintenant ?? new Date()).getTime();
  const chemins = [...new Set(urls.map(cheminDuPlan))].filter((c): c is string => c !== null);
  const dates = new Map<string, Date>();
  try {
    for (let i = 0; i < chemins.length; i += TAILLE_LOT_LECTURE) {
      const lignes = await prisma.seoPageEmpreinte.findMany({
        where: { chemin: { in: chemins.slice(i, i + TAILLE_LOT_LECTURE) } },
        select: { chemin: true, modifieeLe: true },
      });
      for (const l of lignes) {
        // `NaN <= x` est faux : une date illisible est refusée comme une date future.
        if (l.modifieeLe.getTime() <= maintenant) dates.set(l.chemin, l.modifieeLe);
      }
    }
  } catch (err) {
    console.error(
      `[lastmod-reel] dates réelles illisibles (${err instanceof Error ? err.name : "erreur"}) : dates actuelles servies`,
    );
    return REPLI_SEUL;
  }
  return (url, repli) => {
    const chemin = cheminDuPlan(url) ?? "";
    const reelle = dates.get(chemin);
    if (reelle === undefined) return repli;
    if (LISTES_HORS_EMPREINTE.has(chemin) && (repli instanceof Date || typeof repli === "string")) {
      const t = new Date(repli).getTime();
      if (t > reelle.getTime() && t <= maintenant) return repli;
    }
    return reelle;
  };
}

/** Applique les dates réelles à un plan `MetadataRoute.Sitemap`. Éteint : le tableau reçu, inchangé. */
export async function daterEntrees(entrees: MetadataRoute.Sitemap): Promise<MetadataRoute.Sitemap> {
  if (!lastmodReelActif()) return entrees;
  const lastmodPour = await lecteurLastmod(entrees.map((e) => e.url));
  return entrees.map((e) => {
    const lastModified = lastmodPour(e.url, e.lastModified);
    return lastModified === undefined ? e : { ...e, lastModified };
  });
}
