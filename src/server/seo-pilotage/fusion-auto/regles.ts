/**
 * Fusion automatique des corrections de classe A SEULEMENT (décision D3, fiche P-autonomie-7) : les RÈGLES. Module PUR,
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
export const PAGES_MAX = 20;
/** Même forme que `scripts/seo-equipe/pousser.sh`. */
export const RE_BRANCHE = /^seo-equipe\/[0-9]{4}-S[0-9]{2}-[a-z0-9]+(-[a-z0-9]+)*$/;
export const RE_SHA = /^[0-9a-f]{40}$/;
/** Chemin français d'une page statique, sans paramètre. */
export const RE_CHEMIN = /^\/fr(\/[a-z0-9-]+)+$/;

/** Liste FERMÉE : recette de classe A → le seul fichier permis. On ne peut qu'y RETIRER des lignes. */
export const RECETTES_FUSION = {
  absente_du_plan: { fichier: "src/app/sitemap.ts" },
} as const satisfies Partial<Record<CauseDiagnostic, { readonly fichier: string }>>;
export type RecetteFusion = keyof typeof RECETTES_FUSION;

export const estRecetteFusion = (v: unknown): v is RecetteFusion =>
  typeof v === "string" &&
  Object.hasOwn(RECETTES_FUSION, v) &&
  RECETTES[v as RecetteFusion].classe === "A";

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
  readonly created_at?: string;
  readonly updated_at?: string;
}

const RE_MENTION = /verdict[\W_]*fusion/i;
const RE_BON = /^VERDICT-FUSION BON ([0-9a-f]{40}) ([a-z0-9_]+)$/;

/**
 * Relecture, dans un commentaire du PROPRIÉTAIRE du dépôt.
 *  - ACCORD : le commentaire ENTIER est `VERDICT-FUSION BON <sha complet> <recette>`, jamais modifié.
 *  - Toute autre ligne qui parle de VERDICT-FUSION vaut REFUS, même mal écrite, citée ou cachée, sauf si
 *    elle cite le sha complet d'un autre commit (et pas celui-ci).
 * Un refus sur ce commit ne se rattrape pas : il faut un nouveau commit.
 */
export function lireRelecture(
  commentaires: ReadonlyArray<CommentaireLu>,
  proprietaire: string,
  sha: string,
): { readonly recette: RecetteFusion } | { readonly motif: Motif } {
  let recette: string | null = null;
  for (const c of commentaires) {
    if (c.user?.login !== proprietaire || c.user.type !== "User") continue;
    const corps = c.body ?? "";
    const bon = RE_BON.exec(corps);
    if (bon?.[1] === sha && c.created_at && c.created_at === c.updated_at) {
      recette = bon[2]!;
      continue;
    }
    for (const ligne of corps.split(/[\r\n]+/)) {
      if (!RE_MENTION.test(ligne)) continue;
      const autreCommit = /\b[0-9a-f]{40}\b/.test(ligne) && !ligne.includes(sha.slice(0, 7));
      if (!autreCommit) return { motif: "relecture_refus" };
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
  const { fichier } = RECETTES_FUSION[recette];
  if (fichiers.length === 0) return { motif: "diff_illisible" };
  if (fichiers.some((f) => f.filename !== fichier)) return { motif: "chemin" };
  const f = fichiers[0]!;
  if (fichiers.length !== 1 || f.status !== "modified") return { motif: "chemin" };
  if (f.additions + f.deletions > LIGNES_MAX) return { motif: "taille" };
  if (!f.patch) return { motif: "diff_illisible" };

  const chemins: string[] = [];
  let retraits = 0;
  for (const ligne of f.patch.split("\n")) {
    if (ligne.startsWith("@@") || ligne.startsWith(" ") || ligne === "") continue;
    if (!ligne.startsWith("-")) return { motif: "forme" };
    retraits += 1;
    const texte = ligne.slice(1);
    const m = RE_LIGNE_CHEMIN.exec(texte);
    if (m) chemins.push(`/fr${m[1]}`);
    // Le commentaire d'une ligne retirée part avec elle ; rien n'est ajouté.
    else if (!RE_LIGNE_COMMENTAIRE.test(texte)) return { motif: "forme" };
  }
  // Diff coupé par GitHub : les comptes ne tombent pas juste.
  if (f.additions !== 0 || retraits !== f.deletions) return { motif: "diff_illisible" };
  const uniques = new Set(chemins);
  if (uniques.size === 0 || uniques.size !== chemins.length) return { motif: "forme" };
  if (uniques.size > PAGES_MAX) return { motif: "taille" };
  return { chemins: [...uniques].sort() };
}

const DEBUT_BLOC = "export const EXCLUDED_FROM_INDEX: ReadonlyArray<PathnameKey> = [\n";

function decouper(texte: string): { tete: string; bloc: string[]; suite: string } | null {
  const [tete, reste, ...trop] = texte.split(DEBUT_BLOC);
  if (tete === undefined || reste === undefined || trop.length > 0) return null;
  const lignes = reste.split("\n");
  const fin = lignes.indexOf("];");
  if (fin < 0) return null;
  return { tete, bloc: lignes.slice(0, fin), suite: lignes.slice(fin).join("\n") };
}

/**
 * Les deux textes entiers du fichier : seul le bloc `EXCLUDED_FROM_INDEX` a changé, uniquement par
 * retrait, et les pages retirées sont EXACTEMENT celles du diff. Le diff seul ne dit pas où sont ses lignes.
 */
export function verifierBloc(
  avant: string,
  apres: string,
  chemins: ReadonlyArray<string>,
): boolean {
  const a = decouper(avant);
  const b = decouper(apres);
  if (!a || !b || a.tete !== b.tete || a.suite !== b.suite) return false;
  const retirees: string[] = [];
  let i = 0;
  for (const ligne of a.bloc) {
    if (ligne === b.bloc[i]) i += 1;
    else if (RE_LIGNE_CHEMIN.test(ligne)) retirees.push(`/fr${RE_LIGNE_CHEMIN.exec(ligne)![1]}`);
    else if (!RE_LIGNE_COMMENTAIRE.test(ligne)) return false;
  }
  return (
    i === b.bloc.length &&
    retirees.length > 0 &&
    retirees.sort().join("\n") === [...chemins].sort().join("\n")
  );
}

export interface PageLue {
  readonly status: number;
  readonly entetes: Pick<Headers, "get">;
  readonly html: string;
}

/** Entités numériques et échappements de script, remis en clair. Sert à REFUSER, jamais à admettre. */
function enClair(html: string): string {
  const lettre = (tout: string, code: number) =>
    code <= 0x10ffff ? String.fromCodePoint(code) : tout;
  return html
    .replace(/&#x([0-9a-f]+);?/gi, (t, h: string) => lettre(t, parseInt(h, 16)))
    .replace(/&#([0-9]+);?/g, (t, d: string) => lettre(t, parseInt(d, 10)))
    .replace(/\\u\{([0-9a-f]+)\}/gi, (t, h: string) => lettre(t, parseInt(h, 16)))
    .replace(/\\(?:u([0-9a-f]{4})|x([0-9a-f]{2}))/gi, (t, u?: string, x?: string) =>
      lettre(t, parseInt(u ?? x ?? "", 16)),
    );
}

/** Ce que le navigateur n'affiche pas comme balises : commentaires (même jamais fermés) et textes de script. */
const RE_HORS_BALISES =
  /<!--[\s\S]*?(?:-->|$)|<(script|style|template|textarea|title)\b[\s\S]*?(?:<\/\1\s*>|$)/gi;

const canoniques = (html: string) =>
  (html.match(/<link\b[^>]*>/gi) ?? []).filter((l) => /\brel\s*=\s*["']?canonical\b/i.test(l));

/** Consigne posée ou redirection faite après coup par un script. */
const RE_SCRIPT_DOUTEUX = [
  /robots[^<>]{0,60}\bnone\b/i,
  /googlebot[^<>]{0,60}\bnone\b/i,
  /\bcontent\\*["']?\s*[:=,]\s*\\*["']\s*none\b/i,
  /\blocation\s*\.\s*(?:replace|assign)\s*\(/i,
];

/**
 * La page EN LIGNE a-t-elle sa place au plan ? Réponse 200 sans redirection, page entière, le mot
 * `noindex` NULLE PART (texte, script, commentaire, entités), une seule canonique, égale à elle-même.
 * La liste des exclusions ne contient presque que des exclusions voulues, et le relevé du site peut se
 * tromper : la page servie tranche, et tout doute refuse.
 */
export function pageAPublier(page: PageLue, url: string): boolean {
  if (page.status !== 200) return false;
  if (/noindex|none/i.test(page.entetes.get("x-robots-tag") ?? "")) return false;
  if (/rel\s*=\s*"?[^";,]*canonical/i.test(page.entetes.get("link") ?? "")) return false;
  // Page coupée : ce qui manque ne se juge pas.
  if (!/<\/html\s*>\s*$/i.test(page.html)) return false;
  const clair = enClair(page.html);
  if (/noindex/i.test(clair) || RE_SCRIPT_DOUTEUX.some((re) => re.test(clair))) return false;
  // Brut ET en clair : une entité décodée (« > ») peut aussi couper une balise en deux.
  const metas = `${page.html}\n${clair}`.match(/<meta\b[^>]*>/gi) ?? [];
  if (
    metas.some(
      (m) => /http-equiv\s*=\s*["']?refresh/i.test(m) || (/bot/i.test(m) && /\bnone\b/i.test(m)),
    )
  )
    return false;
  // Une seule en tout, et c'est une vraie balise : ni dans un commentaire, ni dans un script.
  const vraies = canoniques(page.html.replace(RE_HORS_BALISES, ""));
  return (
    vraies.length === 1 &&
    canoniques(page.html).length === 1 &&
    canoniques(clair).length === 1 &&
    /\bhref\s*=\s*["']([^"']*)["']/i.exec(vraies[0]!)?.[1] === url
  );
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
