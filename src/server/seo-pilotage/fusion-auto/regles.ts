/**
 * Fusion automatique des corrections de classe A et B (fiche P-autonomie-7) : les RÈGLES. Module PUR,
 * exécuté depuis `main` par `scripts/ci/seo-fusion-auto.ts` et par le site (`journal.ts`).
 *
 * Le contenu d'une PR est une DONNÉE. Il n'est jamais exécuté ni recopié : seule une forme de diff
 * fermée passe (des lignes « "/chemin", » du plan du site), tout le reste est refusé. Un article, un
 * texte publié, un workflow, une migration, un secret, un prix, une garde, une dépendance ou un test
 * ne peuvent donc pas passer : aucun de ces fichiers n'est dans la table.
 */
import type { VerdictRecette } from "../actions/verdict-recette";
import { RECETTES, type CauseDiagnostic } from "../diagnostic/recettes";
import { typePageDepuisChemin } from "../donnees/types-page";

/** Fusions automatiques en 24 heures glissantes. */
export const FUSIONS_MAX_24H = 1;
export const LIGNES_MAX = 60;
/** Classe B : lot canari. */
export const PAGES_MAX = { A: 20, B: 10 } as const;
/** Même forme que `scripts/seo-equipe/pousser.sh`. */
export const RE_BRANCHE = /^seo-equipe\/[0-9]{4}-S[0-9]{2}-[a-z0-9]+(-[a-z0-9]+)*$/;
export const RE_SHA = /^[0-9a-f]{40}$/;
/** Chemin français d'une page statique, sans paramètre. */
export const RE_CHEMIN = /^\/fr(\/[a-z0-9-]+)+$/;

interface RegleRecette {
  readonly fichier: string;
  /** `retrait` : on retire des lignes de la liste des pages exclues ; `ajout` : on en ajoute. */
  readonly sens: "retrait" | "ajout";
}

/** Liste FERMÉE : recette → le seul fichier et le seul sens de changement permis. */
export const RECETTES_FUSION = {
  absente_du_plan: { fichier: "src/app/sitemap.ts", sens: "retrait" },
  redirection: { fichier: "src/app/sitemap.ts", sens: "ajout" },
} as const satisfies Partial<Record<CauseDiagnostic, RegleRecette>>;
export type RecetteFusion = keyof typeof RECETTES_FUSION;

export const estRecetteFusion = (v: unknown): v is RecetteFusion =>
  typeof v === "string" &&
  Object.hasOwn(RECETTES_FUSION, v) &&
  RECETTES[v as RecetteFusion].classe !== "C";

/** Codes fermés : ils vont au journal et dans un résumé public. */
export const MOTIFS = [
  "fork",
  "branche",
  "base",
  "brouillon",
  "sans_relecture",
  "relecture_refus",
  "recette",
  "ci_incomplete",
  "ci_rouge",
  "chemin",
  "forme",
  "taille",
  "diff_illisible",
  "disjoncteur",
  "recette_non_eprouvee",
  "page_non_concernee",
  "temoin_absent",
  "fusion_en_cours",
  "plafond_24h",
  "deja_tentee",
  "journal_illisible",
  "indisponible",
] as const;
export type Motif = (typeof MOTIFS)[number];

export interface PrLue {
  readonly number: number;
  readonly state: string;
  readonly draft?: boolean;
  readonly head: {
    readonly ref: string;
    readonly sha: string;
    readonly repo: { readonly full_name: string } | null;
  };
  readonly base: { readonly ref: string; readonly repo: { readonly full_name: string } };
}

export function jugerPr(pr: PrLue, depot: string): Motif | null {
  if (pr.head.repo?.full_name !== depot || pr.base.repo.full_name !== depot) return "fork";
  if (pr.head.ref.length > 80 || !RE_BRANCHE.test(pr.head.ref)) return "branche";
  if (pr.base.ref !== "main" || pr.state !== "open" || !RE_SHA.test(pr.head.sha)) return "base";
  return pr.draft === false ? null : "brouillon";
}

export interface CommentaireLu {
  readonly body?: string | null;
  readonly user: { readonly login: string; readonly type: string } | null;
}

/**
 * Relecture : une ligne seule, dans un commentaire du PROPRIÉTAIRE du dépôt (même principe que
 * `garde-argent.sh`) : `VERDICT-FUSION BON <sha complet> <recette>` ou `VERDICT-FUSION REFUS <sha complet>`.
 * Un REFUS sur ce commit ne se rattrape pas : il faut un nouveau commit.
 */
export function lireRelecture(
  commentaires: ReadonlyArray<CommentaireLu>,
  proprietaire: string,
  sha: string,
): { readonly recette: RecetteFusion } | { readonly motif: Motif } {
  let recette: string | null = null;
  for (const c of commentaires) {
    if (c.user?.login !== proprietaire || c.user.type !== "User") continue;
    for (const ligne of (c.body ?? "").split(/\r?\n/)) {
      const m =
        /^VERDICT-FUSION (?:(BON) ([0-9a-f]{40}) ([a-z0-9_]+)|(REFUS) ([0-9a-f]{40}))$/.exec(ligne);
      if (!m) continue;
      if (m[4] && m[5] === sha) return { motif: "relecture_refus" };
      if (m[1] && m[2] === sha) recette = m[3] ?? null;
    }
  }
  if (recette === null) return { motif: "sans_relecture" };
  return estRecetteFusion(recette) ? { recette } : { motif: "recette" };
}

/** Contextes exigés par la protection de `main`, rendus par GitHub Actions. */
export const CONTEXTES_EXIGES = [
  "Gate A · per-commit",
  "Gate A · couverture",
  "Gate B · per-PR",
  "Gate D · Prisma migrate deploy (DB fresh)",
] as const;
export const APP_GITHUB_ACTIONS = 15368;

export interface ControleLu {
  readonly id: number;
  readonly name: string;
  readonly status: string;
  readonly conclusion: string | null;
  readonly app: { readonly id: number } | null;
}

/** Tous les contrôles du commit : le dernier de chaque nom compte, aucun en cours, aucun raté. */
export function jugerCi(controles: ReadonlyArray<ControleLu>): Motif | null {
  const derniers = new Map<string, ControleLu>();
  for (const c of controles) {
    const cle = `${c.app?.id ?? 0}|${c.name}`;
    const vu = derniers.get(cle);
    if (!vu || c.id > vu.id) derniers.set(cle, c);
  }
  const tous = [...derniers.values()];
  if (tous.some((c) => c.status !== "completed")) return "ci_incomplete";
  if (tous.some((c) => !["success", "skipped", "neutral"].includes(c.conclusion ?? "")))
    return "ci_rouge";
  // « skipped » ne vaut pas « vert » pour un contexte exigé.
  return CONTEXTES_EXIGES.every(
    (nom) => derniers.get(`${APP_GITHUB_ACTIONS}|${nom}`)?.conclusion === "success",
  )
    ? null
    : "ci_incomplete";
}

export interface FichierLu {
  readonly filename: string;
  readonly status: string;
  readonly additions: number;
  readonly deletions: number;
  readonly patch?: string;
}

const RE_LIGNE_CHEMIN = /^ {2}"((?:\/[a-z0-9-]+)+)",$/;
const RE_LIGNE_COMMENTAIRE = /^ {2}\/\/( |$)/;

/** Le diff, réduit à la liste des pages qu'il change. Tout écart de forme est un refus. */
export function analyserDiff(
  fichiers: ReadonlyArray<FichierLu>,
  recette: RecetteFusion,
): { readonly chemins: ReadonlyArray<string> } | { readonly motif: Motif } {
  const regle: RegleRecette = RECETTES_FUSION[recette];
  if (fichiers.length === 0) return { motif: "diff_illisible" };
  if (fichiers.some((f) => f.filename !== regle.fichier)) return { motif: "chemin" };
  const f = fichiers[0]!;
  if (fichiers.length !== 1 || f.status !== "modified") return { motif: "chemin" };
  if (f.additions + f.deletions > LIGNES_MAX) return { motif: "taille" };
  if (!f.patch) return { motif: "diff_illisible" };

  const chemins: string[] = [];
  let ajouts = 0;
  let retraits = 0;
  for (const ligne of f.patch.split("\n")) {
    if (ligne.startsWith("@@") || ligne.startsWith(" ") || ligne === "") continue;
    const texte = ligne.slice(1);
    if (ligne.startsWith("+")) ajouts += 1;
    else if (ligne.startsWith("-")) retraits += 1;
    else return { motif: "forme" };
    if (ligne.startsWith("+") !== (regle.sens === "ajout")) return { motif: "forme" };
    const m = RE_LIGNE_CHEMIN.exec(texte);
    if (m) chemins.push(`/fr${m[1]}`);
    // Le commentaire d'une ligne retirée part avec elle ; aucun commentaire n'est ajouté.
    else if (regle.sens !== "retrait" || !RE_LIGNE_COMMENTAIRE.test(texte))
      return { motif: "forme" };
  }
  // Diff coupé par GitHub : les comptes ne tombent pas juste.
  if (ajouts !== f.additions || retraits !== f.deletions) return { motif: "diff_illisible" };
  const uniques = new Set(chemins);
  if (uniques.size === 0 || uniques.size !== chemins.length) return { motif: "forme" };
  const classe = RECETTES[recette].classe === "A" ? "A" : "B";
  if (uniques.size > PAGES_MAX[classe]) return { motif: "taille" };
  return { chemins: [...uniques].sort() };
}

/** Prouvée = verdict « efficace » pour le type de CHAQUE page, et aucun « nuisible » sur aucun type. */
export function recetteEprouvee(
  verdicts: ReadonlyArray<Pick<VerdictRecette, "recette" | "typePage" | "verdict">>,
  recette: RecetteFusion,
  chemins: ReadonlyArray<string>,
): boolean {
  const siens = verdicts.filter((v) => v.recette === recette);
  if (chemins.length === 0 || siens.some((v) => v.verdict === "nuisible")) return false;
  const types = new Set(siens.filter((v) => v.verdict === "efficace").map((v) => v.typePage));
  return chemins.every((c) => types.has(typePageDepuisChemin(c)));
}
