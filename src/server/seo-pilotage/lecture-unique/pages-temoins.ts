/**
 * G6 · Lecture des pages témoins pour l'écran « Santé ». LECTURE SEULE.
 * `undefined` = jamais passée (bloc absent) ; des nombres et des chemins publics seulement.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import {
  CLE_RELEVE_TEMOINS,
  CLE_VERIF_TEMOINS,
  type Ecart,
  type ReleveTemoins,
  type VerifTemoins,
} from "../pages-temoins/types";

export interface VuePagesTemoins {
  readonly verifieLe: string;
  readonly motif: string;
  readonly releveLe: string | null;
  readonly comparees: number | null;
  readonly regressions: number | null;
  readonly illisibles: number | null;
  readonly exemples: ReadonlyArray<Ecart>;
}

export async function lirePagesTemoins(
  prisma: Pick<PrismaClient, "contentGenConfig">,
): Promise<VuePagesTemoins | undefined> {
  const lire = async (key: string) =>
    (await prisma.contentGenConfig.findUnique({ where: { key }, select: { value: true } }))?.value;
  const verif = (await lire(CLE_VERIF_TEMOINS)) as unknown as VerifTemoins | undefined;
  if (!verif?.verifieLe) return undefined;
  const releve = (await lire(CLE_RELEVE_TEMOINS)) as unknown as ReleveTemoins | undefined;
  const dernier = releve?.dernier ?? null;
  return {
    verifieLe: verif.verifieLe,
    motif: verif.motif,
    releveLe: releve?.releveLe ?? null,
    comparees: dernier?.comparaison.comparees ?? null,
    regressions: dernier?.comparaison.regressions ?? null,
    illisibles: dernier?.illisibles ?? null,
    exemples: dernier?.comparaison.exemples ?? [],
  };
}
