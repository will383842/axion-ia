/** N12 : dernières valeurs importées par amélioration, pour l'onglet « Google ». Table absente ⇒ « indisponible ». */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { estTableAbsente } from "../interrupteur";

export interface ResumeEnrichi {
  readonly type: string;
  readonly jour: string;
  readonly valide: number | null;
  readonly avertissement: number | null;
  readonly invalide: number | null;
}

export async function lireResumeEnrichis(
  prisma: Pick<PrismaClient, "seoMotifJour">,
): Promise<ReadonlyArray<ResumeEnrichi> | "indisponible"> {
  try {
    const lignes = await prisma.seoMotifJour.findMany({
      where: {
        source: "csv",
        motif: { startsWith: "enrichi:" },
        NOT: { motif: { contains: ":probleme:" } },
      },
      orderBy: { date: "desc" },
      // Une ligne par motif (sa dernière date) : un type importé il y a longtemps reste affiché.
      distinct: ["motif"],
      select: { date: true, motif: true, nombre: true },
    });
    const parType = new Map<string, ResumeEnrichi>();
    for (const l of lignes) {
      const [, type, etat] = l.motif.split(":");
      if (!type || !etat) continue;
      const jour = l.date.toISOString().slice(0, 10);
      const cur = parType.get(type);
      if (cur && cur.jour !== jour) continue; // seul le jour le plus récent de ce type
      const base = cur ?? { type, jour, valide: null, avertissement: null, invalide: null };
      if (etat === "valide" || etat === "avertissement" || etat === "invalide") {
        parType.set(type, { ...base, [etat]: l.nombre });
      }
    }
    return [...parType.values()].sort((a, b) => a.type.localeCompare(b.type));
  } catch (e) {
    if (estTableAbsente(e)) return "indisponible";
    throw e;
  }
}
