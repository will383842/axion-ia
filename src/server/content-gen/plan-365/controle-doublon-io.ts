/**
 * Contrôle anti-doublon d'un sujet du plan (plan 365 + liste prioritaire 2027) — lectures Prisma.
 * Appelé trois fois, avec les MÊMES règles (`quality/garde-doublon-sujet`) :
 *  1. au choix du sujet (`tickPlan365`, via `articlesPublies` + `autresPages` + `contenusEnFile`) ;
 *  2. juste avant la rédaction payante (`content-gen-worker`) ;
 *  3. juste avant la publication d'un nouvel article (`content-publish-worker`) : là, en mode
 *     `horsBlog: "signaler"`, seuls les articles publiés et les jobs en file annulent ; un voisin
 *     FAQ, glossaire, guide ou page de cas concrets est seulement signalé
 *     (`chercherVoisinHorsBlog`), l'article déjà écrit et payé n'est pas perdu.
 * Aucune migration. Un doublon est ÉCARTÉ (job `cancelled`, motif `plan365_doublon_*`, jamais
 * repris) et ne bloque jamais le sujet suivant. Échec OUVERT sur panne de lecture : une base
 * illisible ne doit pas arrêter la production (le job est alors contrôlé à l'étape suivante).
 * Exception : le rejeu avant publication sans relecture demande `surPanne: "lever"`, pour ne pas
 * confondre « aucun doublon » et « contrôle non fait ».
 */

import { OU_RETIRE_JAMAIS_PUBLIE } from "../publication/retrait-marque";
import type { Prisma } from "../../../../prisma/generated/client";
import { prisma } from "@/lib/prisma";
import { TERMES_GLOSSAIRE } from "@/content/glossaire-reference";
import { NOM_GUIDE, textesPageGuide } from "@/content/guide-ia-page";
import type { AutrePagePubliee } from "./plan-365";
import { relectureExigeeParOrigine } from "../quality/relecture-obligatoire";
import { titleOfPayload } from "../quality/dedup-guard";
import {
  detecterDoublonSujet,
  type ContenuExistant,
  type DoublonDetecte,
} from "../quality/garde-doublon-sujet";
import { pagesCasConcrets } from "../quality/pages-cas-concrets";

/** Statuts d'un job dont le contenu n'est pas (encore) publié : « en file ». */
export const STATUTS_EN_FILE = [
  "queued",
  "running",
  "needs_review",
  "approved",
  "publishing",
] as const;

const LIMITE_FILE = 5000;

export function estJobDuPlan(inputPayload: unknown): boolean {
  return relectureExigeeParOrigine(inputPayload);
}

export async function lireContenusEnFile(args: {
  /** Le job qui demande le contrôle : jamais comparé à lui-même. */
  readonly exclureJobId?: string;
  /**
   * Ne compare qu'aux jobs créés AVANT celui-ci : deux brouillons voisins ne s'écartent pas l'un
   * l'autre (le plus ancien garde sa place), et un sujet jamais encore créé n'en a pas.
   */
  readonly creesAvant?: Date;
}): Promise<ReadonlyArray<{ titre: string; slug: string }>> {
  const bornes = {
    ...(args.exclureJobId ? { id: { not: args.exclureJobId } } : {}),
    ...(args.creesAvant ? { createdAt: { lt: args.creesAvant } } : {}),
  };
  const lire = (statut: Prisma.ContentGenJobWhereInput) =>
    prisma.contentGenJob.findMany({
      where: { ...statut, ...bornes },
      orderBy: { createdAt: "desc" },
      take: LIMITE_FILE,
      select: { inputPayload: true },
    });
  const vivants = await lire({ status: { in: [...STATUTS_EN_FILE] } });
  // Retirés « pour de bon » : comptés comme l'était la fiche approuvée.
  const lignes = [...vivants, ...((await lire(OU_RETIRE_JAMAIS_PUBLIE)) ?? [])];
  return lignes.flatMap((l) => {
    const titre = titleOfPayload(l.inputPayload);
    return titre ? [{ titre, slug: "" }] : [];
  });
}

export async function lireArticlesPublies(
  args: {
    /** L'article que l'on rafraîchit : jamais comparé à lui-même. */
    readonly exclureArticleId?: string;
  } = {},
): Promise<ReadonlyArray<{ titre: string; slug: string }>> {
  const lignes = await prisma.articleTranslation.findMany({
    where: {
      locale: "fr",
      article: { status: "published" },
      ...(args.exclureArticleId ? { articleId: { not: args.exclureArticleId } } : {}),
    },
    select: { title: true, slug: true },
  });
  return lignes.map((l) => ({ titre: l.title, slug: l.slug }));
}

/**
 * Pages publiées qui ne sont pas des articles du blog : questions de la FAQ publiée (base),
 * termes du glossaire, titres des guides et pages de cas concrets (dans le code, sans lecture).
 * Une lecture de la FAQ qui échoue LÈVE : l'appelant décide. Échec FERMÉ au tick et au dépôt (le contrôle
 * ne se dit jamais complet sans la FAQ) ; ouvert seulement dans `chercherDoublonSujet`.
 * Glossaire : la page a pour H1 « <terme> · définition » ; la question « Qu'est-ce que <terme> ? »
 * n'est qu'une carte de réponse, pas un titre : on compare au terme, plus strict.
 * Les FAQ, termes et guides sont comparés par leur titre seul (slug vide) : un slug d'un mot
 * (« rag ») ferait refuser tout sujet qui contient ce mot.
 */
export async function lireAutresPages(): Promise<ReadonlyArray<AutrePagePubliee>> {
  const faq = await prisma.fAQ.findMany({
    where: { status: "published" },
    select: { questionFr: true, slug: true },
  });
  return [
    ...faq.map((f) => ({
      titre: f.questionFr,
      slug: "",
      slugReel: f.slug,
      genre: "faq" as const,
    })),
    ...TERMES_GLOSSAIRE.map((t) => ({ titre: t.term, slug: "", genre: "glossaire" as const })),
    ...titresDesGuides().map((titre) => ({ titre, slug: "", genre: "guide" as const })),
    ...pagesCasConcrets(),
  ];
}

/**
 * Titres des guides : le nom du guide et le titre de sa page. Les guides piliers du blog sont des
 * articles publiés, déjà comparés par `lireArticlesPublies`.
 */
export function titresDesGuides(): ReadonlyArray<string> {
  const titres = [NOM_GUIDE.fr, textesPageGuide("fr").meta.title];
  return [...new Set(titres.map((t) => t.trim()).filter((t) => t.length > 0))];
}

/**
 * Premier doublon d'un titre contre tous les contenus publiés et en file, ou `null`.
 * `null` aussi quand la lecture échoue (échec ouvert, voir l'en-tête), sauf `surPanne: "lever"`.
 */
export async function chercherDoublonSujet(args: {
  readonly titre: string;
  readonly motCle?: string;
  readonly jobId: string;
  readonly jobCreeLe: Date;
  /**
   * `"refuser"` (défaut) : les autres pages (FAQ, glossaire, guides) font partie du corpus.
   * `"signaler"` : corpus = articles publiés + jobs en file seulement ; les autres pages se
   * lisent à part, par `chercherVoisinHorsBlog`.
   */
  readonly horsBlog?: "refuser" | "signaler";
  /** `"lever"` : toute lecture en panne (FAQ comprise) remonte à l'appelant. Défaut : échec ouvert. */
  readonly surPanne?: "lever";
  /** Article rafraîchi par ce job : retiré des articles publiés comparés. */
  readonly exclureArticleId?: string;
}): Promise<DoublonDetecte | null> {
  try {
    const [publies, enFile, autres] = await Promise.all([
      lireArticlesPublies(args.exclureArticleId ? { exclureArticleId: args.exclureArticleId } : {}),
      lireContenusEnFile({ exclureJobId: args.jobId, creesAvant: args.jobCreeLe }),
      // FAQ illisible : on garde le contrôle des articles et de la file (échec ouvert, journalisé).
      args.horsBlog === "signaler"
        ? Promise.resolve([] as ReadonlyArray<AutrePagePubliee>)
        : lireAutresPages().catch((e: unknown) => {
            if (args.surPanne === "lever") throw e;
            console.warn(
              JSON.stringify({
                event: "plan365.doublon_autres_pages_illisibles",
                erreur: e instanceof Error ? e.message : String(e),
              }),
            );
            return [] as ReadonlyArray<AutrePagePubliee>;
          }),
    ]);
    const corpus: ContenuExistant[] = [
      ...publies.map((p) => ({ ...p, source: "publie" as const })),
      ...autres.map((p) => ({ ...p, source: "publie" as const })),
      ...enFile.map((p) => ({ ...p, source: "en_file" as const })),
    ];
    return detecterDoublonSujet(
      { titre: args.titre, ...(args.motCle ? { motCle: args.motCle } : {}) },
      corpus,
    );
  } catch (e) {
    if (args.surPanne === "lever") throw e;
    return null;
  }
}

/**
 * Premier voisin parmi les AUTRES pages publiées (FAQ, glossaire, guides), ou `null`. Sert à
 * signaler sans annuler (publication). `null` aussi quand la lecture échoue (échec ouvert).
 */
export async function chercherVoisinHorsBlog(args: {
  readonly titre: string;
  readonly motCle?: string;
}): Promise<DoublonDetecte | null> {
  try {
    const autres = await lireAutresPages();
    return detecterDoublonSujet(
      { titre: args.titre, ...(args.motCle ? { motCle: args.motCle } : {}) },
      autres.map((p) => ({ ...p, source: "publie" as const })),
    );
  } catch (e) {
    console.warn(
      JSON.stringify({
        event: "plan365.doublon_autres_pages_illisibles",
        erreur: e instanceof Error ? e.message : String(e),
      }),
    );
    return null;
  }
}
