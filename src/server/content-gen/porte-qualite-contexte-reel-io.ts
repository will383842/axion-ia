/**
 * Porte qualité : accès base / réseau du CONTEXTE RÉEL (lot L3). Séparé de `porte-qualite/`
 * (modules purs). Une seule fabrique, partagée par le point final et la chaîne.
 */

import { prisma } from "@/lib/prisma";
import { readKillSwitchFailSafe } from "@/server/content-gen/config-store";
import { buildEmbeddingInput, embed, OPENAI_EMBEDDING_DIMENSION } from "./dedup/openai-embedder";
import { embedVoyage, VOYAGE_EMBEDDING_DIMENSION } from "./dedup/voyage-embedder";
import { ARTICLE_EMBEDDING_COLUMN, getEmbeddingProvider } from "./dedup/embedding-provider";
import { buildVoyageEmbeddingText } from "./dedup/texte-a-vectoriser";
import { texteDe, nettoyer } from "./porte-qualite/html";
import { contenuDepuisSortie } from "./porte-qualite/observation";
import { cosinus } from "./porte-qualite/semantique";
import { chargerCarteRequetes } from "./strategie/carte-requetes-source";
import { completerContexteReel, type PortsContexteReel } from "./porte-qualite/contexte-reel";
import {
  declarerIntention,
  type IssueDeclaration,
  type PortsDeclaration,
} from "./porte-qualite/declarer-intention";
import { testerLienSite, type FetchLien } from "./porte-qualite/test-lien";
import type { ContenuPorte, ContextePorte, VoisinSemantique } from "./porte-qualite/types";

const VOISINS_RETENUS = 5;

function urlSite(): string {
  return process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://axion-ia.com";
}

/** Vecteur du brouillon, calculé comme celui des articles publiés (même texte, même fournisseur). */
async function vecteurDuBrouillon(
  contenu: ContenuPorte,
): Promise<{ vecteur: ReadonlyArray<number>; colonne: string }> {
  const provider = getEmbeddingProvider();
  const bodyText = texteDe(nettoyer(contenu.corpsHtml));
  if (provider === "voyage") {
    const arret = await readKillSwitchFailSafe();
    if (arret.active) throw new Error("coupure d'urgence des embeddings active");
    const r = await embedVoyage(
      buildVoyageEmbeddingText({
        title: contenu.titre,
        metaDescription: contenu.metaDescription,
        bodyText,
      }),
    );
    if (!r || r.embedding.length !== VOYAGE_EMBEDDING_DIMENSION) {
      throw new Error("embedding Voyage indisponible");
    }
    return { vecteur: r.embedding, colonne: ARTICLE_EMBEDDING_COLUMN.voyage };
  }
  const r = await embed(
    buildEmbeddingInput({
      title: contenu.titre,
      ...(contenu.metaDescription ? { metaDescription: contenu.metaDescription } : {}),
      bodyText,
    }),
  );
  if (!r || r.embedding.length !== OPENAI_EMBEDDING_DIMENSION) {
    throw new Error("embedding OpenAI indisponible");
  }
  return { vecteur: r.embedding, colonne: ARTICLE_EMBEDDING_COLUMN.openai };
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
  // `colonne` vient d'une table de constantes (jamais d'une entrée externe).
  const manquants = (await prisma.$queryRawUnsafe(
    `SELECT count(*)::int AS n FROM articles WHERE status = 'published' AND "${colonne}" IS NULL`,
  )) as Array<{ n: number }>;
  if ((manquants[0]?.n ?? 1) > 0) {
    throw new Error(
      `${manquants[0]?.n ?? "?"} article(s) publié(s) sans vecteur : corpus incomplet`,
    );
  }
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
  return [...publies, ...(await voisinsEnFile(jobId, vecteur))];
}

const STATUTS_EN_FILE = [
  "running_qa",
  "quality_improving",
  "needs_review",
  "approved",
  "publishing",
] as const;
const FILE_MAX = 15;

/**
 * Contenus EN FILE (pas encore publiés, donc sans vecteur en base) : leur texte est vectorisé
 * comme le brouillon. Trop nombreux, ou un seul vecteur impossible : on lève (« indisponible »),
 * jamais un « ok » calculé sur une partie du corpus (B06 : publié OU en file).
 */
async function voisinsEnFile(
  jobId: string,
  vecteur: ReadonlyArray<number>,
): Promise<ReadonlyArray<VoisinSemantique>> {
  const jobs = await prisma.contentGenJob.findMany({
    where: { id: { not: jobId }, status: { in: [...STATUTS_EN_FILE] } },
    select: { id: true, outputJsonRaw: true },
    take: FILE_MAX + 1,
  });
  if (jobs.length > FILE_MAX) throw new Error(`plus de ${FILE_MAX} contenus en file`);
  const out: VoisinSemantique[] = [];
  for (const j of jobs) {
    const autre = contenuDepuisSortie("blog_article", j.outputJsonRaw);
    if (!autre) continue; // pas encore de texte : rien à doubler
    const v = await vecteurDuBrouillon(autre);
    const c = cosinus(vecteur, v.vecteur);
    out.push({
      id: j.id,
      type: "contenu_en_file",
      url: null,
      etat: "en_file",
      cosinus: c ?? Number.NaN, // illisible : B06 le tient pour « non évalué »
    });
  }
  return out;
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
