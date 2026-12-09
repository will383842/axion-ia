/**
 * Lecture de l'import « IA générative » (Google) et « AI Performance » (Bing) pour l'onglet « IA et
 * Bing » (G7). LECTURE SEULE. Chaque source est lue séparément : `null` = illisible (jamais 0),
 * `etat: "vide"` = rien n'a été déposé, `perime: true` = dépôt plus ancien que `PEREMPTION_IA_JOURS`
 * (cadence mensuelle × 2).
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { CLES_IA, type ImportIaStocke } from "../ia-generative/stockage";
import type { SourceIa } from "../ia-generative/lecture-csv";

export const PEREMPTION_IA_JOURS = 62;
const MS_JOUR = 86_400_000;

export type LectureIa =
  | { readonly etat: "vide" }
  | { readonly etat: "ok"; readonly perime: boolean; readonly import: ImportIaStocke };

export interface IaGenerative {
  readonly google: LectureIa | null;
  readonly bing: LectureIa | null;
}

function valide(v: unknown, source: SourceIa): v is ImportIaStocke {
  if (!v || typeof v !== "object") return false;
  const o = v as Record<string, unknown>;
  return (
    o["source"] === source &&
    typeof o["importeLe"] === "string" &&
    Array.isArray(o["parJour"]) &&
    Array.isArray(o["pages"]) &&
    typeof o["total"] === "object" &&
    o["total"] !== null
  );
}

export function construireLectureIa(
  valeur: unknown,
  source: SourceIa,
  maintenant: Date,
): LectureIa | null {
  if (valeur === null || valeur === undefined) return { etat: "vide" };
  if (!valide(valeur, source)) return null;
  const t = Date.parse(valeur.importeLe);
  const perime = Number.isNaN(t) || maintenant.getTime() - t > PEREMPTION_IA_JOURS * MS_JOUR;
  return { etat: "ok", perime, import: valeur };
}

export async function lireIaGenerative(
  prisma: Pick<PrismaClient, "contentGenConfig">,
  maintenant: Date,
): Promise<IaGenerative> {
  const lire = async (source: SourceIa): Promise<LectureIa | null> => {
    try {
      const ligne = await prisma.contentGenConfig.findUnique({
        where: { key: CLES_IA[source] },
        select: { value: true },
      });
      return construireLectureIa(ligne?.value ?? null, source, maintenant);
    } catch {
      return null;
    }
  };
  const [google, bing] = await Promise.all([lire("google"), lire("bing")]);
  return { google, bing };
}
