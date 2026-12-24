/**
 * Registre versionné des corrections posées PAR UNE CAUSE de diagnostic (recettes éprouvées). Chaque
 * PR de correction y ajoute UNE entrée ; la tâche `meta-statiques` en fait des lignes
 * `SeoModification` d'origine `recette:<cause>`, que la mesure d'effets puis `verdict-recette.ts` lisent.
 *
 * Entrée : `{ "cause": "absente_du_plan", "pages": ["/fr/..."], "pr": 123, "misEnLigneLe": "AAAA-MM-JJ" }`.
 * `cause` : liste fermée de `diagnostic/recettes.ts`. `pages` : chemins relatifs `/fr...`.
 * `misEnLigneLe` : le jour où la correction est SERVIE (pas celui de la fusion).
 * Une entrée invalide est ignorée et comptée, jamais une erreur.
 */
import { z } from "zod";

import { CAUSES_GOOGLE, CAUSES_INTERNES, type CauseDiagnostic } from "../diagnostic/recettes";
import { normaliserChemin } from "../donnees/chemins";
import registreBrut from "./registre.json";

export const PAGES_MAX_PAR_ENTREE = 100;
export const ENTREES_MAX = 100;
/** `SeoModification.cibleId` est un VarChar(120). */
const CIBLE_ID_MAX = 120;
/** `SeoModification.prNumero` est un entier de 32 bits. */
const PR_MAX = 2_147_483_647;
/** Lettres, chiffres, `/`, `-`, `_`, `.`, `~` : ni paramètre, ni ancre, ni espace, ni encodage. */
const CHEMIN_SIMPLE = /^[\p{L}\p{N}/_.~-]+$/u;

const CAUSES = [...CAUSES_GOOGLE, ...CAUSES_INTERNES] as [CauseDiagnostic, ...CauseDiagnostic[]];

const jourValide = (s: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00.000Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};

const EntreeSchema = z
  .object({
    cause: z.enum(CAUSES),
    pages: z.array(z.string().min(1).max(500)).min(1).max(PAGES_MAX_PAR_ENTREE),
    pr: z.number().int().positive().max(PR_MAX),
    misEnLigneLe: z.string().refine(jourValide, "date AAAA-MM-JJ"),
  })
  .strict();

/** Une page d'une entrée valide. */
export interface PageCorrigee {
  readonly cause: CauseDiagnostic;
  readonly chemin: string;
  readonly pr: number;
  readonly misEnLigneLe: string;
}

export interface RegistreRecettesLu {
  readonly entrees: ReadonlyArray<PageCorrigee>;
  /** Entrées refusées en entier : une seule page fausse refuse l'entrée. */
  readonly ignorees: number;
}

/** Une ligne par (page, cause). */
export const cibleIdRecette = (p: Pick<PageCorrigee, "chemin" | "cause">): string =>
  `${p.chemin}#${p.cause}`;

/** Chemin français relatif, ou `null` : ni URL complète, ni « //hôte ». */
function cheminValide(brut: string, cause: CauseDiagnostic): string | null {
  if (!CHEMIN_SIMPLE.test(brut) || !/^\/fr(\/|$)/i.test(brut)) return null;
  const chemin = normaliserChemin(brut);
  if (!chemin || !/^\/fr(\/|$)/.test(chemin)) return null;
  return cibleIdRecette({ chemin, cause }).length <= CIBLE_ID_MAX ? chemin : null;
}

/** Valide un registre brut ; ne lève jamais. */
export function lireRegistreRecettes(brut: unknown): RegistreRecettesLu {
  if (!Array.isArray(brut)) return { entrees: [], ignorees: 1 };
  const entrees: PageCorrigee[] = [];
  let ignorees = Math.max(0, brut.length - ENTREES_MAX);
  for (const item of brut.slice(0, ENTREES_MAX)) {
    const p = EntreeSchema.safeParse(item);
    const chemins = p.success ? p.data.pages.map((x) => cheminValide(x, p.data.cause)) : [];
    if (!p.success || chemins.some((c) => c === null)) {
      ignorees += 1;
      continue;
    }
    const { cause, pr, misEnLigneLe } = p.data;
    for (const chemin of chemins as string[]) entrees.push({ cause, chemin, pr, misEnLigneLe });
  }
  return { entrees, ignorees };
}

/** Le registre versionné, tel quel (validé à la lecture). */
export const REGISTRE_RECETTES: unknown = registreBrut;
