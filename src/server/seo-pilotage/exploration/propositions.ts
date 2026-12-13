/**
 * Propositions de réduction du budget gaspillé (lot 26). Module PUR : il n'écrit nulle part,
 * en particulier jamais dans `robots.ts`. Une proposition n'est qu'une ligne d'un instantané.
 *
 * - `technique_autorisee` : `/api`, `/_next/data`, console admin (aucune page publique en jeu) ;
 * - `accord_will` : tout dossier public.
 * Un blocage qui couvrirait une page indexable est REFUSÉ (classé dans `refusees`).
 */
import { DOSSIER_ADMIN, type StatDossier } from "./dossiers";

export const SEUIL_PART_GASPILLEE = 0.5;
export const SEUIL_PASSAGES = 20;

const TECHNIQUES = new Set(["/api", "/_next/data", DOSSIER_ADMIN]);

export type Autorisation = "technique_autorisee" | "accord_will";

export interface Proposition {
  readonly dossier: string;
  readonly passages: number;
  readonly part: number;
  readonly action: string;
  readonly autorisation: Autorisation;
}

export function blocageCouvreUnePage(prefixe: string, pagesIndexables: readonly string[]): boolean {
  if (prefixe === DOSSIER_ADMIN) return false;
  const p = prefixe.replace(/\/+$/, "");
  return pagesIndexables.some((u) => u === p || u.startsWith(`${p}/`));
}

export function construirePropositions(
  dossiers: readonly StatDossier[],
  pagesIndexables: readonly string[],
): { propositions: Proposition[]; refusees: Proposition[] } {
  const propositions: Proposition[] = [];
  const refusees: Proposition[] = [];
  for (const d of dossiers) {
    if (d.passages < SEUIL_PASSAGES || d.part < SEUIL_PART_GASPILLEE) continue;
    const technique = TECHNIQUES.has(d.dossier);
    const p: Proposition = {
      dossier: d.dossier,
      passages: d.passages,
      part: Math.round(d.part * 1000) / 1000,
      action: technique
        ? "Interdire ce dossier à Googlebot dans robots.txt (aucune page publique concernée)."
        : "Dossier public : exploration gaspillée, décision de Will avant tout blocage ou redirection.",
      autorisation: technique ? "technique_autorisee" : "accord_will",
    };
    (blocageCouvreUnePage(d.dossier, pagesIndexables) ? refusees : propositions).push(p);
  }
  return { propositions, refusees };
}
