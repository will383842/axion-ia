/**
 * Alertes d'évaluateur à fermeture humaine (`resolutionAuto: false`) : une fermeture à la main
 * tient tant que le fait est le même. Sans ce filtre, le balayage la recrée à chaque passage.
 *
 * Même fait : même code, même cible, mêmes titre, message et niveau que la DERNIÈRE ligne fermée,
 * fermée à la main, et cause constatée sans interruption depuis. Dans le doute (cible absente,
 * motif absent, panne de lecture), l'alerte revient.
 */
import { prisma } from "@/lib/prisma";
import { CLE_MOTIF, enObjet, MOTIF_A_LA_MAIN } from "@/lib/alertes/motif-fermeture";
import { ALERTE_CATALOGUE } from "./catalogue";
import type { AlerteNiveau } from "../../../../prisma/generated/client";

/** Posée quand un balayage complet ne constate plus la cause : la fermeture ne vaut plus. */
const CLE_CAUSE_CESSEE = "causeCessee";

interface Fait {
  readonly code: string;
  readonly cibleId?: string;
  readonly titre: string;
  readonly message: string;
  readonly niveau: AlerteNiveau;
}

const cle = (code: string, cibleId: string | null | undefined) => `${code}::${cibleId ?? "null"}`;
const aLaMain = (code: string) => ALERTE_CATALOGUE[code]?.resolutionAuto === false;

/** Les candidates à créer : toutes, moins celles que quelqu'un a déjà fermées sur le même fait. */
export async function sansFermeesALaMain<T extends Fait>(candidates: readonly T[]): Promise<T[]> {
  const visees = candidates.filter((c) => c.cibleId !== undefined && aLaMain(c.code));
  if (visees.length === 0) return [...candidates];
  try {
    const fermees = await prisma.alerteSysteme.findMany({
      where: {
        resolue: true,
        code: { in: [...new Set(visees.map((c) => c.code))] },
        cibleId: { in: [...new Set(visees.map((c) => c.cibleId as string))] },
      },
      orderBy: { resolueAt: "desc" },
      select: {
        code: true,
        cibleId: true,
        titre: true,
        message: true,
        niveau: true,
        metadata: true,
      },
    });
    const derniere = new Map<string, (typeof fermees)[number]>();
    for (const f of fermees) {
      const k = cle(f.code, f.cibleId);
      if (!derniere.has(k)) derniere.set(k, f);
    }
    return candidates.filter((c) => {
      if (c.cibleId === undefined || !aLaMain(c.code)) return true;
      const f = derniere.get(cle(c.code, c.cibleId));
      if (f === undefined) return true;
      const meta = enObjet(f.metadata);
      return !(
        meta[CLE_MOTIF] === MOTIF_A_LA_MAIN &&
        meta[CLE_CAUSE_CESSEE] !== true &&
        f.titre === c.titre &&
        f.message === c.message &&
        f.niveau === c.niveau
      );
    });
  } catch (err) {
    console.warn(
      "[alertes-service] fermetures à la main non relues (fail-soft) :",
      err instanceof Error ? err.message : String(err),
    );
    return [...candidates];
  }
}

/**
 * Note les fermetures à la main dont la cause n'est plus constatée, y compris quand une règle est
 * en échec : on ne sait pas alors si la cause tient, donc l'alerte reviendra. Une panne ne doit
 * jamais garder fermée une vraie alerte.
 */
export async function noterCausesCessees(
  candidates: readonly Fait[],
  codesTronques: readonly string[],
): Promise<void> {
  try {
    const fermees = await prisma.alerteSysteme.findMany({
      where: {
        resolue: true,
        cibleId: { not: null },
        code: {
          in: Object.keys(ALERTE_CATALOGUE).filter((c) => aLaMain(c) && !codesTronques.includes(c)),
        },
        metadata: { path: [CLE_MOTIF], equals: MOTIF_A_LA_MAIN },
      },
      select: { id: true, code: true, cibleId: true, metadata: true },
    });
    const actives = new Set(candidates.map((c) => cle(c.code, c.cibleId)));
    for (const f of fermees) {
      const meta = enObjet(f.metadata);
      if (meta[CLE_MOTIF] !== MOTIF_A_LA_MAIN || meta[CLE_CAUSE_CESSEE] === true) continue;
      if (actives.has(cle(f.code, f.cibleId))) continue;
      await prisma.alerteSysteme.update({
        where: { id: f.id },
        data: { metadata: { ...meta, [CLE_CAUSE_CESSEE]: true } as never },
      });
    }
  } catch (err) {
    console.warn(
      "[alertes-service] causes disparues non notées (fail-soft) :",
      err instanceof Error ? err.message : String(err),
    );
  }
}
