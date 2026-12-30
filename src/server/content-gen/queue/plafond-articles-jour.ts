/**
 * Plafond d'ARTICLES du jour : une seule définition, lue par l'orchestrateur et la reprise (qui
 * prévoient) et par le worker d'écriture (qui tient le plafond au moment d'écrire).
 */
import {
  plafondGenerationEffectif,
  type PolitiquesRelecture,
} from "@/server/content-gen/quality/relecture-obligatoire";
import {
  resolveCapPerDay,
  type DailyGenerationCap,
} from "@/server/content-gen/scheduler/anti-burst";

/** Motif de report quand toutes les places d'articles du jour sont prises. Pas une question d'argent. */
export const MOTIF_PLAFOND_ARTICLES = "plafond_articles";

export function plafondArticlesDuJour(
  plafond: DailyGenerationCap | null | undefined,
  politiques: PolitiquesRelecture | null | undefined,
  /** Voie du plan 365 publiée sans relecture : elle n'est pas bridée par la relecture obligatoire. */
  plan365PublicationAuto = false,
): number {
  return plafondGenerationEffectif(
    { maxPerDay: resolveCapPerDay(plafond) },
    politiques,
    plan365PublicationAuto,
  );
}
