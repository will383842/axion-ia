/**
 * Garde-fous du correcteur classe A (fiche O5-r). Module PUR. Il ne code rien, n'ouvre rien et ne
 * fusionne rien : il dit QUOI peut partir en PR et QUELS fichiers une telle PR a le droit de toucher.
 * La fusion reste humaine (P-autonomie-7 + décision de Will).
 *
 * ÉTEINT PAR DÉFAUT : `SEO_CORRECTEUR_ENABLED="true"` exact. Appelant : le dossier de passage
 * (`equipe/dossier.ts`, section `correcteur`), lu par le chef de l'équipe SEO/GEO. Il est construit
 * par le SITE : l'interrupteur se pose donc sur le site.
 */
import { posix } from "node:path";

import type { VerdictRecette } from "../actions/verdict-recette";
import { RECETTES, type CauseDiagnostic } from "../diagnostic/recettes";
import { typePageDepuisChemin } from "../donnees/types-page";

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

export const correcteurActif = (
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean => env["SEO_CORRECTEUR_ENABLED"] === "true";

/**
 * Candidats tirés du relevé « hors plan » (seule recette de classe A qui a une source : « absente du
 * plan »). « Éprouvée » = un verdict « efficace » de cette recette pour le type de la page, et aucun
 * verdict « nuisible » de la recette sur aucun type.
 */
export function candidatsCorrecteur(
  horsPlan: ReadonlyArray<string>,
  verdicts: ReadonlyArray<Pick<VerdictRecette, "recette" | "typePage" | "verdict">>,
): Candidat[] {
  const cause = "absente_du_plan" satisfies CauseDiagnostic;
  const siens = verdicts.filter((v) => v.recette === cause);
  const nuisible = siens.some((v) => v.verdict === "nuisible");
  const eprouves = new Set(
    nuisible ? [] : siens.filter((v) => v.verdict === "efficace").map((v) => v.typePage),
  );
  return [true, false].flatMap((eprouvee) => {
    const pages = horsPlan.filter((p) => eprouves.has(typePageDepuisChemin(p)) === eprouvee);
    return pages.length > 0 ? [{ cause, eprouvee, pages }] : [];
  });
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
  if (!correcteurActif(env)) return { pr: [], ecartes: [] };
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
