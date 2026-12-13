/** Import GSC (V2-5) : dernier fichier déposé, pour l'onglet « Google ». Table absente ⇒ « indisponible ». */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { estTableAbsente } from "../interrupteur";

export interface DernierImport {
  readonly importeLe: string;
  readonly type: string;
  readonly motif: string | null;
}

export async function lireDernierImport(
  prisma: Pick<PrismaClient, "seoImportGsc">,
): Promise<DernierImport | null | "indisponible"> {
  try {
    const l = await prisma.seoImportGsc.findFirst({
      orderBy: { importeLe: "desc" },
      select: { importeLe: true, type: true, motif: true },
    });
    return l ? { importeLe: l.importeLe.toISOString(), type: l.type, motif: l.motif } : null;
  } catch (e) {
    if (estTableAbsente(e)) return "indisponible";
    throw e;
  }
}
