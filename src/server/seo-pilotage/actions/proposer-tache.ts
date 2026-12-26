/**
 * Tâche `propositions` (lot 2 SEO-GSC, P14 branché) suivie de la tâche `auto-borne` (lot 5, P16).
 * INJECTÉE dans le worker `seo-pilotage` par `worker.ts` (zone du contenu automatisé : l'appel à
 * Claude n'est pas importé par le fichier du worker). ÉTEINTE par défaut.
 *
 * - mode `observation` (défaut) : « saute », AUCUNE lecture d'opportunité, AUCUN appel ;
 * - mode `proposition` : lit les opportunités ouvertes `titre_meta` des articles du blog (dernier
 *   calcul seulement), écarte les pages refusées ou expirées depuis peu, puis appelle
 *   `proposerModifications` (plafond 10 ouvertes, chiffre inventé refusé, verrou 28 jours) avec le
 *   générateur réel ; le coût est réservé avant chaque appel (porte P0) ; panne : aucune écriture ;
 * - mode `auto_borne` : propose aussi (metaDescription seulement, même chemin et même porte de
 *   coût), fait expirer les anciennes, puis traite la file par `tacheAutoBornee` ; si la production
 *   saute (Claude éteint, porte de coût), la file déjà ouverte est traitée quand même.
 *
 * Champ proposé : `metaDescription` seulement (le seul que P16 sait écrire seul). Une proposition
 * de titre reste une décision du dirigeant (hors de ce lot).
 * Rien n'écrit sur le site ici : une proposition est une ligne `proposee` du journal P13.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { detecterInterdits } from "../adaptateur/axion-lib-contenu-interdits-publication";
import { BlogClaudeRefusError } from "../adaptateur/axion-server-content-gen-providers-blog-claude-ledger";
import { interrupteurBlogClaude } from "../adaptateur/axion-server-content-gen-providers-blog-claude";
import {
  creerJobPorteur,
  type JobPorteur,
} from "../adaptateur/axion-server-content-gen-providers-job-porteur";
import { normaliserChemin } from "../donnees";
import { CLE_CONFIG_PILOTAGE, modeDepuisValeur, pilotageSeoActif } from "../interrupteur";
import { lireDisjoncteur } from "../equipe/disjoncteur";
import { tacheAutoBornee } from "./auto-borne-tache";
import type { BilanAutoBorne } from "./auto-borne";
import { semaineDuDernierCalcul } from "../opportunites/pistes-ouvertes";
import {
  articlesEnPause,
  expirerPropositions,
  proposerModifications,
  type DependancesProposer,
  type OpportuniteEntree,
} from "./proposer";
import { exigerColonnesRegistre } from "./registre";
import { creerProduireTexte, PLAFOND_PASSE_PROPOSITIONS_USD } from "./proposer-reel";

/** Candidats par passage : borne le coût d'une passe (un texte refusé est repayé au passage suivant). */
export const CANDIDATS_PAR_PASSAGE = 5;
const OPPORTUNITES_LUES = 100;
const CHAMP_PROPOSE = "metaDescription";

type BasePropositions = Pick<
  PrismaClient,
  | "contentGenConfig"
  | "seoOpportunite"
  | "articleTranslation"
  | "seoModification"
  | "$transaction"
  | "$queryRaw"
>;

export interface DepsTachePropositions {
  readonly prisma: BasePropositions;
  readonly maintenant?: () => Date;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly creerPorteur?: typeof creerJobPorteur;
  readonly blogClaudeActif?: () => boolean;
  readonly fabriquerProduireTexte?: (porteur: JobPorteur) => DependancesProposer["produireTexte"];
  readonly conforme?: (texte: string) => Promise<boolean>;
  /** Disjoncteur de l'équipe (P-autonomie-10). */
  readonly disjoncte?: () => Promise<boolean>;
  readonly traiterAuto?: (d: { maintenant: Date }) => Promise<BilanAutoBorne>;
}

export type IssuePropositions =
  { readonly issue: "saute"; readonly motif: string } | { readonly issue: "fait" };

const conformeDefaut = async (texte: string): Promise<boolean> => {
  try {
    return (
      detecterInterdits(texte, { actualite: false, financementPublicAutorise: false }).length === 0
    );
  } catch {
    return false; // échec fermé
  }
};

/** Slug d'un article du blog (`/fr/blog/<slug>`) ; `null` pour tout autre chemin. */
export function slugArticleDeCible(cible: string): string | null {
  const chemin = normaliserChemin(cible.split("#")[0] ?? "");
  if (!chemin) return null;
  const seg = chemin.split("/").filter(Boolean);
  if (seg[0] === "fr") seg.shift();
  return seg.length === 2 && seg[0] === "blog" && seg[1] ? seg[1] : null;
}

interface Candidats {
  readonly candidats: OpportuniteEntree[];
  /** Articles écartés : refusés ou expirés depuis trop peu de temps. */
  readonly enPause: number;
}

async function lireCandidats(prisma: BasePropositions, maintenant: Date): Promise<Candidats> {
  const semaine = await semaineDuDernierCalcul(prisma);
  if (!semaine) return { candidats: [], enPause: 0 };
  const lignes = await prisma.seoOpportunite.findMany({
    where: { etat: "ouverte", semaine },
    orderBy: { priorite: "desc" },
    take: OPPORTUNITES_LUES,
    select: { id: true, cible: true, typePage: true, details: true },
  });
  const retenues = lignes
    .map((l) => {
      const det = (l.details ?? {}) as { action?: unknown; motif?: unknown };
      return { l, slug: det.action === "titre_meta" ? slugArticleDeCible(l.cible) : null, det };
    })
    .filter((x): x is typeof x & { slug: string } => x.slug !== null);
  if (retenues.length === 0) return { candidats: [], enPause: 0 };
  const traductions = await prisma.articleTranslation.findMany({
    where: {
      locale: "fr",
      slug: { in: [...new Set(retenues.map((r) => r.slug))] },
      article: { status: "published" },
    },
    select: { articleId: true, slug: true },
  });
  const idParSlug = new Map(traductions.map((t) => [t.slug, t.articleId]));
  const enPause = await articlesEnPause(
    prisma as never,
    [...new Set(idParSlug.values())],
    CHAMP_PROPOSE,
    maintenant,
  );
  const sortie: OpportuniteEntree[] = [];
  const vus = new Set<string>();
  for (const r of retenues) {
    const articleId = idParSlug.get(r.slug);
    if (!articleId || enPause.has(articleId) || vus.has(articleId)) continue;
    vus.add(articleId);
    sortie.push({
      id: r.l.id,
      cible: normaliserChemin(r.l.cible.split("#")[0] ?? "") ?? r.l.cible,
      typePage: r.l.typePage ?? "article",
      action: "titre_meta",
      articleId,
      champ: CHAMP_PROPOSE,
      raison:
        typeof r.det.motif === "string" && r.det.motif
          ? r.det.motif
          : "Taux de clic sous la courbe attendue pour cette position.",
    });
    if (sortie.length >= CANDIDATS_PAR_PASSAGE) break;
  }
  return { candidats: sortie, enPause: enPause.size };
}

export async function tachePropositions(d: DepsTachePropositions): Promise<IssuePropositions> {
  const { prisma } = d;
  if (!pilotageSeoActif(d.env)) return { issue: "saute", motif: "interrupteur_eteint" };
  const maintenant = (d.maintenant ?? (() => new Date()))();
  const config = (await prisma.contentGenConfig.findUnique({ where: { key: CLE_CONFIG_PILOTAGE } }))
    ?.value;
  const mode = modeDepuisValeur(config);
  if (mode === "observation") return { issue: "saute", motif: "mode_observation" };
  // P-autonomie-10 : équipe arrêtée ⇒ comme en `observation` (aucun appel payant, aucune écriture).
  const disjoncte =
    d.disjoncte ?? (async () => (await lireDisjoncteur({ prisma, maintenant })).declenche);
  if (await disjoncte()) return { issue: "saute", motif: "disjoncteur" };

  await exigerColonnesRegistre(prisma);

  // Modes `proposition` et `auto_borne` : on propose (metaDescription seulement en `auto_borne`).
  const issue = await proposer(d, config, maintenant);
  if (mode !== "auto_borne") return issue;

  // Mode `auto_borne` : la file ouverte expire et se traite, même si la production a sauté.
  const expirees = await expirerPropositions(prisma as never, maintenant);
  const b = await (
    d.traiterAuto ??
    ((x) => tacheAutoBornee({ prisma, maintenant: x.maintenant, ...(d.env ? { env: d.env } : {}) }))
  )({ maintenant });
  console.warn(
    `[seo-pilotage-worker] auto-borne : ${b.appliquees} appliquée(s), ${b.restees.length} laissée(s) en file, ${expirees} expirée(s)` +
      (issue.issue === "saute" ? ` (production sautée : ${issue.motif})` : ""),
  );
  return { issue: "fait" };
}

async function proposer(
  d: DepsTachePropositions,
  config: unknown,
  maintenant: Date,
): Promise<IssuePropositions> {
  const { prisma } = d;
  const { candidats, enPause } = await lireCandidats(prisma, maintenant);
  if (enPause > 0) {
    console.warn(
      `[seo-pilotage-worker] propositions : ${enPause} page(s) écartée(s), refusée(s) ou expirée(s) depuis peu`,
    );
  }
  if (candidats.length === 0) {
    await expirerPropositions(prisma as never, maintenant);
    console.warn("[seo-pilotage-worker] propositions : aucune opportunité exploitable");
    return { issue: "fait" };
  }
  if (!(d.blogClaudeActif ?? interrupteurBlogClaude)()) {
    return { issue: "saute", motif: "claude_eteint" };
  }
  let porteur: JobPorteur;
  try {
    porteur = await (d.creerPorteur ?? creerJobPorteur)({
      origine: "pilotage",
      plafondJobUsd: PLAFOND_PASSE_PROPOSITIONS_USD,
    });
  } catch (err) {
    if (err instanceof BlogClaudeRefusError) {
      return { issue: "saute", motif: `porte_de_cout:${err.code}` };
    }
    throw err;
  }
  const produireTexte = (d.fabriquerProduireTexte ?? ((p) => creerProduireTexte({ porteur: p })))(
    porteur,
  );

  const bilan = await proposerModifications(
    {
      prisma: prisma as never,
      lireTraduction: async (articleId) => {
        const t = await prisma.articleTranslation.findFirst({
          where: { articleId, locale: "fr" },
          select: { metaTitle: true, metaDescription: true, slug: true },
        });
        return t ?? null;
      },
      produireTexte,
      conforme: d.conforme ?? conformeDefaut,
      lireMode: async () => config,
      ...(d.env ? { env: d.env } : {}),
    },
    candidats,
    maintenant,
  );
  // Des nombres et des motifs fixes seulement : jamais un texte d'article ni une URL.
  const motifs = new Map<string, number>();
  for (const r of bilan.refus) motifs.set(r.motif, (motifs.get(r.motif) ?? 0) + 1);
  console.warn(
    `[seo-pilotage-worker] propositions : ${bilan.crees} créée(s), ${bilan.refus.length} refus ` +
      `(${[...motifs].map(([m, n]) => `${m}:${n}`).join(", ") || "aucun"})${bilan.arret ? `, arrêt ${bilan.arret}` : ""}`,
  );
  return { issue: "fait" };
}
