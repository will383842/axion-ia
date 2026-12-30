/**
 * Panne du fournisseur d'IA pendant un appel de la chaîne (429, 529, 5xx, coupure réseau, délai, crédit
 * ou clé refusés) : elle ne dit rien du sujet. Le contenu est REPORTÉ et reprend ses étapes déjà payées ;
 * il n'est jamais abandonné. Une requête refusée pour son contenu (400, 404, 413) reste une erreur.
 */
import { FactCheckClaudeError } from "../../clients/claude-search";
import { estRefusFacturation } from "../../providers/anthropic-keys";

const REFUS_DU_COMPTE: ReadonlySet<number> = new Set([401, 402, 403]);
const PASSAGERS: ReadonlySet<number> = new Set([408, 409, 429]);
const COUPURE =
  /fetch failed|terminated|socket hang up|timed? ?out|ECONNRESET|ECONNREFUSED|ENOTFOUND|EAI_AGAIN|UND_ERR/i;

/** Phrase courte (jamais le message brut) si c'est une panne du fournisseur, sinon `null`. */
export function panneDuFournisseur(e: unknown): string | null {
  if (!(e instanceof Error)) return null;
  if (e instanceof FactCheckClaudeError) {
    if (e.code !== "appel") return null;
    if (e.status === undefined) return "réponse coupée";
    if (REFUS_DU_COMPTE.has(e.status) || estRefusFacturation(e))
      return `compte refusé (HTTP ${e.status})`;
    return PASSAGERS.has(e.status) || e.status >= 500 ? `HTTP ${e.status}` : null;
  }
  if (e.name === "TimeoutError") return "délai dépassé";
  const cause = e.cause instanceof Error ? `${e.cause.name} ${e.cause.message}` : "";
  const code = (e.cause as { code?: unknown } | undefined)?.code;
  return COUPURE.test(`${e.message} ${cause} ${typeof code === "string" ? code : ""}`)
    ? "coupure réseau"
    : null;
}
