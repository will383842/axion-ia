/**
 * PRÉCHAUFFAGE DES ÉPINGLES APRÈS UNE MISE EN LIGNE (lot S-5, plan § 2.5).
 *
 * Les pages sont construites sous la base bouchon (`stub.invalid`, ADR 0026) : elles sortent SANS
 * image épinglée, et l'ISR ne les repeuple qu'au bout d'une heure. Le job `warm` de
 * `deploy-coolify.yml` appelle donc la route qui s'appuie sur ce module, juste après son appel
 * existant : elle revalide (étiquette PUIS chemin) chaque page qui porte une épingle active et
 * purge l'edge Cloudflare, par paquets de 30 adresses (plafond de l'offre gratuite, par appel).
 *
 * Lecture seule : ce module n'écrit jamais `EpingleSurPage` (seule la réception le fait). Un
 * paquet en échec est compté et journalisé, jamais remonté : les suivants partent quand même.
 * Dépendances injectables, comme `apresReception`.
 */
import { revalidatePath, revalidateTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { revalidateAndPurge } from "@/server/cache/revalidate-and-purge";
import { EXPIRATION_IMMEDIATE } from "@/server/cache/expiration-immediate";
import { etiquetteEpingles } from "./apres-reception";

/** Plafond d'URL par appel de purge Cloudflare Free. */
export const PAQUET_PRECHAUFFAGE = 30;

export interface DepsPrechauffage {
  lireChemins?: () => Promise<ReadonlyArray<string>>;
  revalidateTag?: (tag: string) => void;
  revalidatePath?: (chemin: string) => void;
  revalidateAndPurge?: typeof revalidateAndPurge;
}

export interface BilanPrechauffage {
  readonly chemins: number;
  readonly paquets: number;
  readonly revalides: number;
  readonly purges: number;
  readonly erreurs: number;
}

/** Chemins distincts des épingles NON retirées, ordre stable. */
export async function lireCheminsActifs(): Promise<string[]> {
  const lignes = await prisma.epingleSurPage.findMany({
    where: { retireeLe: null },
    distinct: ["chemin"],
    select: { chemin: true },
    orderBy: { chemin: "asc" },
  });
  return lignes.map((l) => l.chemin);
}

export async function prechaufferEpingles(deps: DepsPrechauffage = {}): Promise<BilanPrechauffage> {
  const lire = deps.lireChemins ?? lireCheminsActifs;
  const tag = deps.revalidateTag ?? ((t: string) => revalidateTag(t, EXPIRATION_IMMEDIATE));
  const chemin = deps.revalidatePath ?? ((c: string) => revalidatePath(c));
  const purger = deps.revalidateAndPurge ?? revalidateAndPurge;

  const tous = [...new Set(await lire())];
  let paquets = 0;
  let revalides = 0;
  let purges = 0;
  let erreurs = 0;

  for (let i = 0; i < tous.length; i += PAQUET_PRECHAUFFAGE) {
    const paquet = tous.slice(i, i + PAQUET_PRECHAUFFAGE);
    paquets += 1;
    try {
      // Étiquette d'abord (le composant lit par `unstable_cache`), puis chemin, puis edge : la
      // purge APRÈS l'origine, jamais l'inverse (GEO-120).
      for (const c of paquet) tag(etiquetteEpingles(c));
      const r = await purger(paquet, chemin, "epingles-prechauffage");
      revalides += r.cheminsRevalides.length;
      purges += r.urlsPurgees.length;
    } catch (err) {
      erreurs += 1;
      console.error(
        JSON.stringify({
          event: "epingles_prechauffage_paquet_echec",
          paquet: paquets,
          chemins: paquet.length,
          erreur: err instanceof Error ? err.message : String(err),
        }),
      );
    }
  }

  return { chemins: tous.length, paquets, revalides, purges, erreurs };
}
