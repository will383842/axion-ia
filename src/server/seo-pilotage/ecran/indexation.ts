/**
 * Onglet « Indexation » (lot 6) et lecture des sitemaps (lot 10) : lectures SEULES.
 * `null` / « indisponible » = non lu, jamais 0. Aucune URL n'est écrite dans un journal.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { codeMotif } from "../motifs/codes";
import {
  CLE_CONFIG_FAMILLES,
  FAMILLES_URL,
  lireEtat,
  tauxDe,
  type TauxFamille,
} from "../inspection/echantillon-familles";
import { decoderEntites } from "../coherence-plan/analyser";
import { typePageDepuisChemin } from "../donnees/types-page";
import { canoniqueDivergente, lireEnrichisBrut, type ResumeEnrichi } from "../inspection/enrichis";
import { diagnostiquer, type CauseGoogle, type Recette } from "../diagnostic";
import { declarationsLegacy, lecteurDeRedirections } from "../redirections-declarees/declarations";
import type {
  GscSitemap,
  GscSitemapsEtat,
} from "../adaptateur/axion-server-content-gen-seo-gsc-client";

export type CleCouverture =
  "indexe" | "explore_non_indexe" | "detecte_non_indexe" | "exclu" | "autre";

export interface GroupeCouverture {
  readonly cle: CleCouverture;
  readonly nombre: number;
  readonly exemples: string[];
}
export interface GroupeType {
  readonly type: string;
  readonly total: number;
  readonly nonIndexees: number;
}
export interface FamillesEcran {
  /** Lundi de la semaine de l'échantillon en cours. */
  readonly semaine: string;
  readonly lignes: {
    famille: string;
    courante: TauxFamille;
    /** Dernière semaine close, ou `null`. */
    precedente: TauxFamille | null;
  }[];
}

export interface IndexationEcran {
  /** P-dc-7 : absent ou `null` tant qu'aucun échantillon par famille n'existe. */
  readonly familles?: FamillesEcran | null;
  readonly total: number;
  readonly parCouverture: GroupeCouverture[];
  readonly parType: GroupeType[];
  readonly canoniquesDivergentes: {
    chemin: string;
    canoniqueGoogle: string;
    canoniqueDeclaree: string;
  }[];
  /** `null` = mémoire des résultats enrichis illisible. */
  readonly enrichis: { chemin: string; resumes: ResumeEnrichi[] }[] | null;
  /** Cause classée et recette (texte fixe) des pages non indexées. Lecture seule. */
  readonly diagnostics?: {
    chemin: string;
    cause: CauseGoogle;
    recette: Pick<Recette, "classe" | "titre">;
  }[];
}

const EXEMPLES = 10;
/**
 * Garde-fou, PAS un échantillon : une adresse par chemin, l'inventaire en compte ~12 000 et grossit (V2-4).
 * L'ancienne limite de 5 000 tronquait les comptes en silence.
 */
const LIMITE_LIGNES = 200_000;
const LIMITE_ENRICHIS = 100;
const LIMITE_DIAGNOSTICS = 100;

/** Codes canoniques (`motifs/codes.ts`) regroupés en cases de l'écran. */
const CASE_DU_CODE: Readonly<Record<string, CleCouverture>> = {
  indexe: "indexe",
  explore_non_indexe: "explore_non_indexe",
  detecte_non_indexe: "detecte_non_indexe",
  noindex: "exclu",
  doublon_sans_canonique: "exclu",
  doublon_canonique_google: "exclu",
};

/**
 * Classe une couverture Google (texte anglais de l'API ou français). Dérivée de `motifs/codes.ts` : le même
 * motif donne la même case que dans l'inventaire et les comptes quotidiens (K5). Un texte que le dictionnaire
 * ne connaît pas garde la reconnaissance par mots d'avant, pour ne rien changer à l'ancien écran.
 */
export function classerCouverture(
  verdict: string | null,
  couverture: string | null,
): CleCouverture {
  const c = (couverture ?? "").toLowerCase();
  const connue = couverture ? CASE_DU_CODE[codeMotif(couverture)] : undefined;
  if (connue) return connue;
  if (c.includes("crawled") && c.includes("not indexed")) return "explore_non_indexe";
  if (c.includes("explor") && c.includes("non index")) return "explore_non_indexe";
  if (c.includes("discovered") && c.includes("not indexed")) return "detecte_non_indexe";
  if (c.includes("détect") && c.includes("non index")) return "detecte_non_indexe";
  if (verdict === "PASS" || c.includes("indexed") || c.startsWith("indexé")) {
    if (!c.includes("not indexed") && !c.includes("non index")) return "indexe";
  }
  if (
    c.includes("excluded") ||
    c.includes("duplicate") ||
    c.includes("alternate page") ||
    c.includes("noindex") ||
    c.includes("exclu")
  )
    return "exclu";
  return "autre";
}

type Lecteur = Pick<PrismaClient, "gscInspection"> &
  Partial<Pick<PrismaClient, "contentGenConfig">>;

/**
 * Ancienne adresse sans `/fr/` qui redirige : il n'y a rien à corriger sur elle. Trois preuves, sinon
 * elle reste au diagnostic : redirection déclarée par le site, motif « Page avec redirection » chez
 * Google, ou même page connue sous `/fr`.
 */
function lecteurAnciennesRedirigees(
  connus: ReadonlySet<string>,
): (chemin: string, couverture: string | null) => boolean {
  const declaree = lecteurDeRedirections();
  const legacy = new Set(declarationsLegacy().sondables.map((d) => d.source));
  return (chemin, couverture) => {
    if (/^\/fr(\/|$)/.test(chemin)) return false;
    return (
      declaree(chemin) ||
      legacy.has(chemin) ||
      (couverture !== null && codeMotif(couverture) === "redirection") ||
      connus.has(chemin === "/" ? "/fr" : `/fr${chemin}`)
    );
  };
}

async function lireFamilles(prisma: Lecteur): Promise<FamillesEcran | null> {
  try {
    const ligne = await prisma.contentGenConfig?.findUnique({
      where: { key: CLE_CONFIG_FAMILLES },
    });
    const etat = lireEtat(ligne?.value);
    if (!etat) return null;
    const avant = etat.historique.at(-1)?.familles;
    return {
      semaine: etat.semaine,
      lignes: FAMILLES_URL.filter((f) => etat.familles[f.nom] || avant?.[f.nom]).map((f) => ({
        famille: f.nom,
        courante: tauxDe(etat.familles[f.nom]?.releves ?? []),
        precedente: avant?.[f.nom] ?? null,
      })),
    };
  } catch {
    return null;
  }
}

export async function lireIndexation(o: {
  readonly prisma: Lecteur;
  readonly redis: { hgetall(cle: string): Promise<Record<string, string>> };
}): Promise<IndexationEcran | null> {
  let lignes: Array<{
    chemin: string;
    verdict: string | null;
    couverture: string | null;
    canoniqueGoogle: string | null;
    canoniqueDeclaree: string | null;
    dernierPassageRobot?: Date | null;
    robotsTxtState?: string | null;
    pageFetchState?: string | null;
    indexingState?: string | null;
  }>;
  try {
    lignes = await o.prisma.gscInspection.findMany({
      orderBy: [{ chemin: "asc" }, { inspecteLe: "desc" }],
      distinct: ["chemin"],
      take: LIMITE_LIGNES,
      select: {
        chemin: true,
        verdict: true,
        couverture: true,
        canoniqueGoogle: true,
        canoniqueDeclaree: true,
        dernierPassageRobot: true,
        robotsTxtState: true,
        pageFetchState: true,
        indexingState: true,
      },
    });
  } catch {
    return null;
  }
  const groupes = new Map<CleCouverture, { nombre: number; exemples: string[] }>();
  const types = new Map<string, { total: number; non: number }>();
  const divergentes: IndexationEcran["canoniquesDivergentes"] = [];
  const diagnostics: NonNullable<IndexationEcran["diagnostics"]> = [];
  const ancienneRedirigee = lecteurAnciennesRedirigees(new Set(lignes.map((l) => l.chemin)));
  for (const l of lignes) {
    const cle = classerCouverture(l.verdict, l.couverture);
    const g = groupes.get(cle) ?? { nombre: 0, exemples: [] };
    g.nombre++;
    if (g.exemples.length < EXEMPLES) g.exemples.push(l.chemin);
    groupes.set(cle, g);
    const t = types.get(typePageDepuisChemin(l.chemin)) ?? { total: 0, non: 0 };
    t.total++;
    if (cle === "explore_non_indexe" || cle === "detecte_non_indexe") t.non++;
    types.set(typePageDepuisChemin(l.chemin), t);
    if (
      cle !== "indexe" &&
      diagnostics.length < LIMITE_DIAGNOSTICS &&
      !ancienneRedirigee(l.chemin, l.couverture)
    ) {
      const d = diagnostiquer({
        chemin: l.chemin,
        couverture: l.couverture,
        canoniqueGoogle: l.canoniqueGoogle,
        canoniqueDeclaree: l.canoniqueDeclaree,
        robotsTxtState: l.robotsTxtState ?? null,
        pageFetchState: l.pageFetchState ?? null,
        indexingState: l.indexingState ?? null,
        dernierPassageRobot: l.dernierPassageRobot ?? null,
      });
      const r = d.etat === "ok" ? d.recettes[0] : undefined;
      if (d.etat === "ok" && d.causeGoogle && r)
        diagnostics.push({
          chemin: l.chemin,
          cause: d.causeGoogle,
          recette: { classe: r.classe, titre: r.titre },
        });
    }
    if (
      l.canoniqueGoogle &&
      l.canoniqueDeclaree &&
      canoniqueDivergente(l.canoniqueGoogle, l.canoniqueDeclaree)
    ) {
      divergentes.push({
        chemin: l.chemin,
        canoniqueGoogle: l.canoniqueGoogle,
        canoniqueDeclaree: l.canoniqueDeclaree,
      });
    }
  }
  let enrichis: IndexationEcran["enrichis"] = null;
  try {
    const brut = await o.redis.hgetall("gsc:inspection:enrichis");
    enrichis = Object.entries(brut)
      .map(([chemin, v]) => ({ chemin, resumes: lireEnrichisBrut(v) }))
      .filter((x): x is { chemin: string; resumes: ResumeEnrichi[] } => x.resumes !== null)
      .filter((x) => x.resumes.length > 0)
      // Google rend des libellés avec entités (« Fils d&#39;Ariane »).
      .map((x) => ({
        ...x,
        resumes: x.resumes.map((r) => ({ ...r, type: decoderEntites(String(r.type)) })),
      }))
      .sort((a, b) => {
        const e = (x: typeof a) => x.resumes.reduce((s, r) => s + r.erreurs, 0);
        return e(b) - e(a) || a.chemin.localeCompare(b.chemin);
      })
      .slice(0, LIMITE_ENRICHIS);
  } catch {
    enrichis = null;
  }
  return {
    total: lignes.length,
    parCouverture: [...groupes].map(([cle, g]) => ({ cle, ...g })),
    parType: [...types]
      .map(([type, t]) => ({ type, total: t.total, nonIndexees: t.non }))
      .sort((a, b) => b.nonIndexees - a.nonIndexees || a.type.localeCompare(b.type)),
    canoniquesDivergentes: divergentes.slice(0, 100),
    enrichis,
    diagnostics,
    familles: await lireFamilles(o.prisma),
  };
}

export type SitemapsEcran =
  | { readonly etat: "eteint" }
  | { readonly etat: "indisponible" }
  | { readonly etat: "ok"; readonly sitemaps: GscSitemap[] };

/** Éteint sauf `GSC_SITEMAPS_LECTURE_ENABLED=true` : sinon aucun appel à Google. */
export async function lireSitemapsEcran(o: {
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly lister: () => Promise<{ etat: GscSitemapsEtat; sitemaps?: GscSitemap[] }>;
}): Promise<SitemapsEcran> {
  const env = o.env ?? process.env;
  if (env["GSC_SITEMAPS_LECTURE_ENABLED"] !== "true") return { etat: "eteint" };
  try {
    const r = await o.lister();
    return r.etat === "ok" && r.sitemaps
      ? { etat: "ok", sitemaps: r.sitemaps }
      : { etat: "indisponible" };
  } catch {
    return { etat: "indisponible" };
  }
}
