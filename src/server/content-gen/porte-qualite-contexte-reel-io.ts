/**
 * Porte qualité : accès base / réseau du CONTEXTE RÉEL (lot L3). Séparé de `porte-qualite/`
 * (modules purs). Une seule fabrique, partagée par le point final et la chaîne.
 */

import { prisma } from "@/lib/prisma";
import { readKillSwitchFailSafe } from "@/server/content-gen/config-store";
import { embedVoyage, VOYAGE_EMBEDDING_DIMENSION } from "./dedup/voyage-embedder";
import { ARTICLE_EMBEDDING_COLUMN } from "./dedup/embedding-provider";
import { buildVoyageEmbeddingText } from "./dedup/texte-a-vectoriser";
import { texteDe, nettoyer } from "./porte-qualite/html";
import { contenuDepuisSortie } from "./porte-qualite/observation";
import { vecteursDeLaFile } from "./vecteurs-file";
import { cosinus, voisinsLesPlusProches } from "./porte-qualite/semantique";
import { chargerCarteRequetes } from "./strategie/carte-requetes-source";
import {
  completerContexteReel,
  prefixeReservation,
  type PortsContexteReel,
} from "./porte-qualite/contexte-reel";
import {
  declarerIntention,
  type IssueDeclaration,
  type PortsDeclaration,
} from "./porte-qualite/declarer-intention";
import { testerLienSite, type FetchLien } from "./porte-qualite/test-lien";
import { ID_FAQ_NON_COMPAREE } from "./porte-qualite/criteres/unicite";
import type { ContenuPorte, ContextePorte, VoisinSemantique } from "./porte-qualite/types";

const VOISINS_RETENUS = 5;

/**
 * Interrupteur de la comparaison avec la FAQ publiée. ABSENT (ou toute valeur autre que « true ») =
 * comportement actuel : la FAQ est comparée. Exactement « true » = FAQ NON comparée : aucun appel
 * d'embeddings pour elle, aucun voisin de type faq.
 */
export const VARIABLE_FAQ_DESACTIVEE = "CONTENT_PORTE_B06_FAQ_DESACTIVEE";

export function faqDesactivee(env: Readonly<Record<string, string | undefined>> = process.env) {
  return env[VARIABLE_FAQ_DESACTIVEE] === "true";
}

function urlSite(): string {
  return process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://axion-ia.com";
}

/** Texte envoyé à Voyage : le même pour le brouillon, la file et les articles publiés. */
function texteVoyageDe(contenu: ContenuPorte): string {
  return buildVoyageEmbeddingText({
    title: contenu.titre,
    metaDescription: contenu.metaDescription,
    bodyText: texteDe(nettoyer(contenu.corpsHtml)),
  });
}

/**
 * Vecteur du brouillon, calculé comme celui des articles publiés (même texte, même fournisseur) :
 * VOYAGE, toujours (OpenAI n'est plus utilisé, quel que soit `CONTENT_EMBEDDING_PROVIDER`).
 */
async function vecteurDuBrouillon(
  contenu: ContenuPorte,
): Promise<{ vecteur: ReadonlyArray<number>; colonne: string }> {
  const arret = await readKillSwitchFailSafe();
  if (arret.active) throw new Error("coupure d'urgence des embeddings active");
  const r = await embedVoyage(texteVoyageDe(contenu));
  if (!r || r.embedding.length !== VOYAGE_EMBEDDING_DIMENSION) {
    throw new Error("embedding Voyage indisponible");
  }
  return { vecteur: r.embedding, colonne: ARTICLE_EMBEDDING_COLUMN.voyage };
}

/**
 * Le vecteur d'un article est écrit juste APRÈS sa mise en ligne. Quand plusieurs articles partent
 * ensemble (réouverture de 8 h), un voisin tout juste publié n'a pas encore le sien : on l'attend
 * quelques secondes au lieu de retenir un article sain. Un article plus ancien sans vecteur, ou une
 * attente dépassée, lève comme avant.
 */
const ATTENTE_VECTEUR_MS = 1_000;
const ATTENTES_VECTEUR_MAX = 15;
const PUBLICATION_RECENTE_MS = 2 * 60_000;

async function attendreCorpusComplet(colonne: string): Promise<void> {
  for (let essai = 0; ; essai++) {
    // `colonne` vient d'une table de constantes (jamais d'une entrée externe).
    const lu = (await prisma.$queryRawUnsafe(
      `SELECT count(*)::int AS n, count(*) FILTER (WHERE published_at >= $1::timestamptz AT TIME ZONE 'UTC')::int AS recents
         FROM articles WHERE status = 'published' AND "${colonne}" IS NULL`,
      new Date(Date.now() - PUBLICATION_RECENTE_MS),
    )) as Array<{ n: number; recents?: number }>;
    const n = lu[0]?.n;
    if (n === 0) return;
    const tousRecents = n !== undefined && lu[0]?.recents === n;
    if (!tousRecents || essai >= ATTENTES_VECTEUR_MAX) {
      throw new Error(`${n ?? "?"} article(s) publié(s) sans vecteur : corpus incomplet`);
    }
    await new Promise((r) => setTimeout(r, ATTENTE_VECTEUR_MS));
  }
}

/**
 * Voisins = articles PUBLIÉS les plus proches du brouillon. Si un seul article publié n'a pas
 * encore son vecteur (rattrapage en cours), la comparaison serait incomplète : on lève, la
 * source devient « indisponible » (jamais un « aucun voisin » trompeur).
 */
async function voisinsReels(
  contenu: ContenuPorte,
  jobId: string,
): Promise<ReadonlyArray<VoisinSemantique>> {
  const { vecteur, colonne } = await vecteurDuBrouillon(contenu);
  const litteral = `[${vecteur.join(",")}]`;
  await attendreCorpusComplet(colonne);
  const lignes = (await prisma.$queryRawUnsafe(
    `SELECT id::text AS id, (1 - ("${colonne}" <=> $1::vector))::float8 AS similarity
       FROM articles
      WHERE status = 'published' AND "${colonne}" IS NOT NULL
      ORDER BY "${colonne}" <=> $1::vector
      LIMIT ${VOISINS_RETENUS}`,
    litteral,
  )) as Array<{ id: string; similarity: number }>;
  const publies = lignes.map((l) => ({
    id: l.id,
    type: "article",
    url: null,
    etat: "publie" as const,
    cosinus: Number(l.similarity),
  }));
  // La FAQ n'est qu'une ALERTE (jamais bloquante) : son échec (au-delà de FAQ_MAX, lot Voyage raté)
  // ne neutralise pas B06 pour les articles et la file. On le journalise et on le dit en preuve.
  let faq: ReadonlyArray<VoisinSemantique>;
  try {
    if (faqDesactivee()) {
      // Interrupteur actif : faq=[] est voulu, mais jamais silencieux (le journal dit pourquoi la FAQ manque).
      console.warn(
        JSON.stringify({
          event: "porte_qualite.b06_faq_desactivee",
          variable: VARIABLE_FAQ_DESACTIVEE,
        }),
      );
      faq = [];
    } else {
      faq = await voisinsFaq(vecteur);
    }
  } catch (e) {
    console.warn(
      JSON.stringify({
        event: "porte_qualite.b06_faq_non_comparee",
        erreur: e instanceof Error ? e.message : String(e),
      }),
    );
    faq = [{ id: ID_FAQ_NON_COMPAREE, type: "faq", url: null, etat: "publie", cosinus: 0 }];
  }
  return [...publies, ...faq, ...(await voisinsEnFile(jobId, vecteur))];
}

/** Questions de la FAQ publiée comparées au maximum (les plus récentes d'abord). */
export const FAQ_MAX = 3000;

/**
 * Voisins = questions de la FAQ PUBLIÉE (leur vecteur n'est pas en base : colonne absente, pas de
 * migration). Texte = question + réponse, vectorisé PAR LOTS avec le cache par empreinte de
 * `vecteursDeLaFile` : une question inchangée n'est jamais renvoyée à Voyage tant que le processus
 * vit. Un lot en échec, un vecteur manquant ou plus de `FAQ_MAX` questions LÈVE ; `voisinsReels` rattrape
 * cette levée (la FAQ n'est qu'une alerte) et la remplace par une preuve « FAQ non comparée ».
 *
 * Après un redémarrage du processus, le cache est vide : tous les vecteurs de la FAQ sont
 * recalculés (par lots de TAILLE_LOT) au premier contrôle, puis servis par le cache, dans la limite
 * de `EMBEDDINGS_MAX_PAR_DEMARRAGE` textes par démarrage (au-delà : la FAQ est « non comparée »).
 * Pas de persistance (pas de migration). `CACHE_MAX` doit rester ≥ 2 × (FAQ_MAX + FILE_MAX).
 */
async function voisinsFaq(
  vecteur: ReadonlyArray<number>,
): Promise<ReadonlyArray<VoisinSemantique>> {
  const lignes = await prisma.fAQ.findMany({
    where: { status: "published" },
    select: { id: true, slug: true, questionFr: true, answerFr: true },
    orderBy: { updatedAt: "desc" },
    take: FAQ_MAX + 1,
  });
  if (lignes.length > FAQ_MAX) {
    // Jamais tronquer en silence : B06 rendrait « ok » sans avoir tout comparé.
    throw new Error(`FAQ publiée au-delà de ${FAQ_MAX} questions : comparaison incomplète`);
  }
  if (lignes.length === 0) return [];
  const vecteurs = await vecteursDeLaFile(
    lignes.map((l) =>
      buildVoyageEmbeddingText({
        title: l.questionFr,
        metaDescription: null,
        bodyText: texteDe(nettoyer(l.answerFr)),
      }),
    ),
    { plafonne: true },
  );
  // Les plus proches seulement (comme les articles) ; un vecteur illisible reste en tête (NaN).
  return voisinsLesPlusProches(
    vecteur,
    lignes.map((l, i) => ({
      id: l.id,
      type: "faq",
      url: `/fr/faq/${l.slug}`,
      etat: "publie" as const,
      embedding: vecteurs[i]!,
    })),
    VOISINS_RETENUS,
  );
}

const STATUTS_EN_FILE = [
  "running_qa",
  "quality_improving",
  "needs_review",
  "approved",
  "publishing",
] as const;
/**
 * Fenêtre de comparaison de la file (jours) : un contenu resté en file plus longtemps n'est plus
 * un « doublon en cours d'écriture » mais un reliquat de relecture ; il ne doit pas rendre B06
 * « non évalué » pour tous les articles suivants (boucle L1). Les contenus PUBLIÉS, eux, sont
 * toujours comparés en entier par `voisinsReels`.
 */
export const FILE_FENETRE_JOURS = 14;
/** Nombre de contenus de la fenêtre comparés au maximum (les plus récents d'abord). */
export const FILE_MAX = 300;
/** Part de `FILE_MAX` à partir de laquelle on alerte, avant que la borne ne morde. */
export const FILE_SEUIL_ALERTE = 0.8;

/**
 * Contenus EN FILE (pas encore publiés, donc sans vecteur en base), créés dans la fenêtre de
 * temps. Le job en cours est seul exclu (il n'est pas son propre voisin) ; deux jobs au même
 * sujet restent tous deux comparés. Les textes sont vectorisés PAR LOTS (`vecteursDeLaFile`,
 * cache mémoire). Plus d'erreur au-delà de la borne : la fenêtre de temps borne la file, les plus
 * récents priment, et une alerte part à 80 % de la borne. Un seul vecteur manquant ou un lot en
 * échec lève toujours (« indisponible »), jamais un « ok » calculé sur un corpus incomplet.
 */
async function voisinsEnFile(
  jobId: string,
  vecteur: ReadonlyArray<number>,
): Promise<ReadonlyArray<VoisinSemantique>> {
  const depuis = new Date(Date.now() - FILE_FENETRE_JOURS * 24 * 3_600_000);
  const jobs = await prisma.contentGenJob.findMany({
    where: { id: { not: jobId }, status: { in: [...STATUTS_EN_FILE] }, createdAt: { gte: depuis } },
    select: { id: true, outputJsonRaw: true },
    orderBy: { createdAt: "desc" },
    take: FILE_MAX + 1,
  });
  if (jobs.length > FILE_MAX) {
    jobs.length = FILE_MAX;
    console.warn(
      JSON.stringify({
        event: "porte_qualite.file_doublon_saturee",
        fenetreJours: FILE_FENETRE_JOURS,
        borne: FILE_MAX,
      }),
    );
  } else if (jobs.length >= FILE_MAX * FILE_SEUIL_ALERTE) {
    console.warn(
      JSON.stringify({
        event: "porte_qualite.file_doublon_proche_saturation",
        enFile: jobs.length,
        borne: FILE_MAX,
      }),
    );
  }
  const avecTexte: Array<{ id: string; texte: string }> = [];
  for (const j of jobs) {
    const autre = contenuDepuisSortie("blog_article", j.outputJsonRaw);
    if (!autre) continue; // pas encore de texte : rien à doubler
    avecTexte.push({ id: j.id, texte: texteVoyageDe(autre) });
  }
  if (avecTexte.length === 0) return [];
  const vecteurs = await vecteursDeLaFile(avecTexte.map((x) => x.texte));
  return avecTexte.map((x, i) => ({
    id: x.id,
    type: "contenu_en_file",
    url: null,
    etat: "en_file" as const,
    // illisible : B06 le tient pour « non évalué »
    cosinus: cosinus(vecteur, vecteurs[i]!) ?? Number.NaN,
  }));
}

export function portsContexteReel(): PortsContexteReel {
  let carte: ReturnType<typeof chargerCarteRequetes> | null = null;
  const limiteLiens = Date.now() + 60_000;
  return {
    // Chargée une seule fois par appel ; une erreur de lecture se propage (source « indisponible »).
    pageProprietaire: async (requete) => {
      carte ??= chargerCarteRequetes();
      const c = await carte;
      // Carte vide = synchronisation Search Console arrêtée ou base neuve : source indisponible,
      // jamais « ce thème n'a pas de page propriétaire ».
      if (c.carte.size === 0) throw new Error("carte des requêtes vide");
      return c.proprietaire(requete);
    },
    lireIntention: async (cle) => {
      const l = await prisma.contentIntention.findUnique({
        where: { requeteNormalisee: cle },
        select: { requeteNormalisee: true, etat: true, pageProprietaire: true, source: true },
      });
      return l;
    },
    voisins: voisinsReels,
    // Échéance globale : passé 60 s, les liens restants sont tenus pour morts (jamais « sains »).
    testerLien: (chemin) =>
      Date.now() > limiteLiens
        ? Promise.resolve("mort" as const)
        : testerLienSite(urlSite(), chemin, ((u, init) => fetch(u, init)) as FetchLien),
  };
}

/** Point d'entrée : contexte de base + quatre sources réelles. Ne lève jamais. */
export async function enrichirContexteReel(
  base: ContextePorte,
  entree: { readonly jobId: string; readonly contenu: ContenuPorte; readonly sortie: unknown },
): Promise<ContextePorte> {
  // Build GH Actions (DATABASE_URL stub) : aucune requête, sources indisponibles.
  if (process.env.DATABASE_URL?.includes("stub.invalid")) return base;
  return completerContexteReel(base, entree, portsContexteReel());
}

/** Accès base du registre des intentions (écriture) : une seule insertion, un seul UPDATE conditionnel. */
export function portsDeclarationReels(): PortsDeclaration {
  let carte: ReturnType<typeof chargerCarteRequetes> | null = null;
  return {
    pageProprietaire: async (cle) => {
      carte ??= chargerCarteRequetes();
      const c = await carte;
      // Carte vide = synchronisation arrêtée : on ne sait pas, on ne déclare rien.
      if (c.carte.size === 0) throw new Error("carte des requêtes vide");
      return c.proprietaire(cle);
    },
    lire: (cle) =>
      prisma.contentIntention.findUnique({
        where: { requeteNormalisee: cle },
        select: { requeteNormalisee: true, etat: true, pageProprietaire: true, source: true },
      }),
    creer: async (l) => {
      try {
        await prisma.contentIntention.create({
          data: {
            requeteNormalisee: l.requeteNormalisee,
            etat: l.etat,
            pageProprietaire: l.pageProprietaire,
            source: l.source,
          },
        });
        return "cree";
      } catch (e) {
        if ((e as { code?: unknown } | null)?.code === "P2002") return "deja_presente";
        throw e;
      }
    },
    reserverSiLibre: async (cle, source) =>
      (
        await prisma.contentIntention.updateMany({
          where: { requeteNormalisee: cle, etat: "libre" },
          data: { etat: "reservee", source },
        })
      ).count > 0,
  };
}

/** B05 : déclare l'intention d'un job au registre (idempotent, ne lève jamais). */
export async function declarerIntentionReelle(
  jobId: string,
  motCle: string,
): Promise<IssueDeclaration> {
  if (process.env.DATABASE_URL?.includes("stub.invalid")) {
    return { issue: "non_declarable", raison: "base factice (build)" };
  }
  return declarerIntention(portsDeclarationReels(), { jobId, motCle });
}

/**
 * B05 : rend une intention réservée par CE job quand il n'est pas publié. Sans cela, un contenu
 * retenu puis rejeté bloquerait le mot-clé sans fin. Une nouvelle tentative la déclare de nouveau.
 * Ne lève jamais ; ne touche ni la réservation d'un autre job, ni une intention couverte.
 */
export async function libererIntentionReelle(jobId: string, cle: string): Promise<void> {
  try {
    await prisma.contentIntention.updateMany({
      where: { requeteNormalisee: cle, etat: "reservee", source: prefixeReservation(jobId) },
      data: { etat: "libre" },
    });
  } catch (e) {
    console.warn(
      JSON.stringify({
        event: "porte_qualite.liberation_echouee",
        jobId,
        erreur: e instanceof Error ? e.message.slice(0, 160) : "inconnue",
      }),
    );
  }
}

async function rendreIntentions(jobIds: ReadonlyArray<string>): Promise<void> {
  if (jobIds.length === 0) return;
  await prisma.contentIntention.updateMany({
    where: { etat: "reservee", source: { in: jobIds.map(prefixeReservation) } },
    data: { etat: "libre" },
  });
}

/**
 * B05 : jobs annulés ou fiches écartées à la MAIN (hors rejet de relecture, voir plus bas) : leurs
 * sujets réservés redeviennent libres. Ne lève jamais ; ne touche pas une intention couverte.
 * Un job qui a un article rattaché garde son sujet, quel que soit son statut : la vérification des
 * faits peut passer en quarantaine le job d'un article déjà en ligne.
 * « Rattaché » se lit dans les deux sens : `Article.generatedByJobId`, et aussi
 * `ContentGenJob.outputBlogPostId` vers un article existant, car un rafraîchissement remplace
 * `generatedByJobId` par son propre job alors que le premier job reste celui d'un article en ligne.
 * Une lecture en panne ne rend rien.
 */
export async function libererIntentionsDeJobsEcartes(jobIds: ReadonlyArray<string>): Promise<void> {
  if (process.env.DATABASE_URL?.includes("stub.invalid")) return;
  try {
    if (jobIds.length === 0) return;
    const articles = await prisma.article.findMany({
      where: { generatedByJobId: { in: [...jobIds] } },
      select: { generatedByJobId: true },
    });
    const avecArticle = new Set(articles.map((a) => a.generatedByJobId));
    const jobs = await prisma.contentGenJob.findMany({
      where: { id: { in: [...jobIds] } },
      select: { id: true, outputBlogPostId: true },
    });
    const sorties = jobs.flatMap((j) => (j.outputBlogPostId ? [j.outputBlogPostId] : []));
    if (sorties.length > 0) {
      const existants = await prisma.article.findMany({
        where: { id: { in: sorties } },
        select: { id: true },
      });
      const ids = new Set(existants.map((a) => a.id));
      for (const j of jobs) {
        if (j.outputBlogPostId && ids.has(j.outputBlogPostId)) avecArticle.add(j.id);
      }
    }
    await rendreIntentions(jobIds.filter((id) => !avecArticle.has(id)));
  } catch (e) {
    console.warn(
      JSON.stringify({
        event: "porte_qualite.liberation_apres_ecartement_echouee",
        jobs: jobIds.length,
        erreur: e instanceof Error ? e.message.slice(0, 160) : "inconnue",
      }),
    );
  }
}

/**
 * B05 : après le REJET de fiches de relecture, rend les intentions réservées par leurs jobs (jobs
 * annulés avec `review_rejected`). Ne lève jamais ; ne touche ni la réservation d'un autre job, ni
 * une intention couverte.
 */
export async function libererIntentionsApresRejet(reviewIds: ReadonlyArray<string>): Promise<void> {
  if (reviewIds.length === 0 || process.env.DATABASE_URL?.includes("stub.invalid")) return;
  try {
    const jobs = await prisma.contentGenJob.findMany({
      where: {
        reviewQueue: { id: { in: [...reviewIds] } },
        status: "cancelled",
        errorMessage: "review_rejected",
      },
      select: { id: true },
    });
    await rendreIntentions(jobs.map((j) => j.id));
  } catch (e) {
    console.warn(
      JSON.stringify({
        event: "porte_qualite.liberation_apres_rejet_echouee",
        fiches: reviewIds.length,
        erreur: e instanceof Error ? e.message.slice(0, 160) : "inconnue",
      }),
    );
  }
}

/** Phrase lisible pour le rapport d'un dépôt ou d'une réparation. */
export function libelleDeclaration(i: IssueDeclaration): string {
  switch (i.issue) {
    case "declaree":
      return `intention « ${i.cle} » déclarée au registre pour ce job`;
    case "deja_a_ce_job":
      return `intention « ${i.cle} » déjà déclarée pour ce job`;
    case "couverte":
      return `intention « ${i.cle} » déjà servie par ${i.page} : écrite « couverte », la porte la refusera (mise à jour ou fusion)`;
    case "conflit":
      return `intention « ${i.cle} » déjà au registre (état « ${i.etat} », autre contenu) : rien d'écrit, la porte la refusera`;
    case "non_declarable":
      return `intention non déclarable : ${i.raison}`;
    case "indisponible":
      return `intention « ${i.cle} » non déclarée (${i.raison}) : à refaire par la commande de réparation`;
  }
}
