/**
 * Onglet « Indexation » › Améliorations par type (lot 27). Lecture SEULE de Redis.
 * Source illisible ou absente → « indisponible » (jamais zéro). Aucune URL dans un journal.
 */
import { CLE_ENRICHIS, lireEnrichisBrut } from "../inspection/enrichis";
import {
  agregerParType,
  comparerAmeliorations,
  lireAgregatBrut,
  type AmeliorationsEcran,
} from "../inspection/ameliorations";

export const CLE_AMELIORATIONS_SEMAINE = "gsc:inspection:ameliorations:semaine";

interface RedisLecture {
  hgetall(cle: string): Promise<Record<string, string>>;
  get?(cle: string): Promise<string | null>;
}

export async function lireAmeliorations(redis: RedisLecture): Promise<AmeliorationsEcran> {
  try {
    const brut = await redis.hgetall(CLE_ENRICHIS);
    const pages = Object.entries(brut ?? {}).flatMap(([chemin, v]) => {
      const resumes = lireEnrichisBrut(v);
      return resumes ? [{ chemin, resumes }] : [];
    });
    if (pages.length === 0) return "indisponible";
    const precedent = redis.get
      ? lireAgregatBrut(await redis.get(CLE_AMELIORATIONS_SEMAINE))
      : null;
    return {
      lignes: comparerAmeliorations(agregerParType(pages), precedent),
      comparee: precedent !== null,
    };
  } catch {
    return "indisponible";
  }
}
