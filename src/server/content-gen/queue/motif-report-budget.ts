/**
 * Budget jamais bloquant : quel refus fait ATTENDRE un article au lieu de le mettre en échec ?
 * Uniquement les plafonds du jour et du mois. Tout le reste (plafond par contenu, configuration,
 * plafond à 0, coupure manuelle) rend `null`.
 */
import { PlafondMensuelError } from "../providers/plafond-mensuel-error";

export type MotifReportBudget = "plafond_jour" | "plafond_mois";

export function motifReportBudget(err: unknown): MotifReportBudget | null {
  if (!(err instanceof Error)) return null;
  // L'équipe éditoriale emballe une erreur survenue avant l'écriture (`ErreurEquipeTransitoire`).
  // Lue par son nom : ne pas importer l'équipe (et son juge) pour si peu.
  if (err.name === "ErreurEquipeTransitoire") {
    return motifReportBudget((err as { origine?: unknown }).origine);
  }
  if (err instanceof PlafondMensuelError) return "plafond_mois";
  if (err.name !== "BlogClaudeRefusError") return null;
  const code = (err as { code?: unknown }).code;
  if (code === "plafond_jour") return "plafond_jour";
  // La réserve Qualiopi se libère avec le compteur du mois : même attente.
  if (code === "plafond_mois" || code === "reserve_qualiopi") return "plafond_mois";
  return null;
}
