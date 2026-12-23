/**
 * Garde-fous du correcteur classe A (fiche O5-r). Module PUR. Il ne code rien, n'ouvre rien et ne
 * fusionne rien : il dit QUOI peut partir en PR et QUELS fichiers une telle PR a le droit de toucher.
 * La fusion reste humaine (P-autonomie-7 + décision de Will).
 *
 * ÉTEINT PAR DÉFAUT : `SEO_CORRECTEUR_ENABLED="true"` exact. L'appelant (le passage qui ouvrirait
 * les PR) n'est pas branché : il demande un workflow et un jeton, hors de ce lot.
 */
import { posix } from "node:path";

import { RECETTES, type CauseDiagnostic } from "../diagnostic/recettes";

export const PR_MAX_PAR_PASSAGE = 3;
export const PAGES_MAX_PAR_PR = 50;

/** Liste BLANCHE de racines, puis exclusions : tout le reste est refusé. */
const RACINES = ["src/", "messages/"];
const INTERDITS: ReadonlyArray<RegExp> = [
  /(^|\/)(__tests__|tests)\//,
  /\.(spec|test)\.[cm]?[jt]sx?$/,
  /(^|\/)proxy\.ts$/,
  /(^|\/)robots[^/]*$/i,
  /(^|\/)journee-ia(\/|$)/,
];

export function cheminsInterdits(fichiers: ReadonlyArray<string>): string[] {
  return fichiers.filter((f) => {
    if (posix.normalize(f) !== f) return true;
    return !RACINES.some((r) => f.startsWith(r)) || INTERDITS.some((m) => m.test(f));
  });
}

export interface Candidat {
  readonly cause: CauseDiagnostic;
  /** Recette « éprouvée » (≥ 3 verdicts efficaces, aucun nuisible). */
  readonly eprouvee: boolean;
  readonly pages: ReadonlyArray<string>;
}

export interface PlanPr {
  readonly pr: ReadonlyArray<{ readonly cause: CauseDiagnostic; readonly pages: string[] }>;
  readonly ecartes: ReadonlyArray<{
    readonly cause: CauseDiagnostic;
    readonly motif: "classe" | "non_eprouvee" | "portee" | "quota";
  }>;
}

export function planifierPr(
  candidats: ReadonlyArray<Candidat>,
  env: Readonly<Record<string, string | undefined>> = process.env,
): PlanPr {
  if (env["SEO_CORRECTEUR_ENABLED"] !== "true") return { pr: [], ecartes: [] };
  const ecartes: Array<PlanPr["ecartes"][number]> = [];
  const parCause = new Map<CauseDiagnostic, Set<string>>();
  for (const c of candidats) {
    if (RECETTES[c.cause].classe !== "A") ecartes.push({ cause: c.cause, motif: "classe" });
    else if (!c.eprouvee) ecartes.push({ cause: c.cause, motif: "non_eprouvee" });
    else {
      const pages = parCause.get(c.cause) ?? new Set<string>();
      for (const p of c.pages) pages.add(p);
      parCause.set(c.cause, pages);
    }
  }
  const pr: Array<PlanPr["pr"][number]> = [];
  for (const [cause, pages] of parCause) {
    if (pages.size === 0 || pages.size > PAGES_MAX_PAR_PR) ecartes.push({ cause, motif: "portee" });
    else if (pr.length >= PR_MAX_PAR_PASSAGE) ecartes.push({ cause, motif: "quota" });
    else pr.push({ cause, pages: [...pages].sort() });
  }
  return { pr, ecartes };
}
