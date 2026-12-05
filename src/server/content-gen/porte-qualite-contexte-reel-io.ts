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
import { chargerCarteRequetes } from "./strategie/carte-requetes-source";
import { completerContexteReel, type PortsContexteReel } from "./porte-qualite/contexte-reel";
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
async function voisinsReels(contenu: ContenuPorte): Promise<ReadonlyArray<VoisinSemantique>> {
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
  return lignes.map((l) => ({
    id: l.id,
    type: "article",
    url: null,
    etat: "publie" as const,
    cosinus: Number(l.similarity),
  }));
}

export function portsContexteReel(): PortsContexteReel {
  let carte: ReturnType<typeof chargerCarteRequetes> | null = null;
  return {
    // Chargée une seule fois par appel ; une erreur de lecture se propage (source « indisponible »).
    pageProprietaire: async (requete) => {
      carte ??= chargerCarteRequetes();
      return (await carte).proprietaire(requete);
    },
    lireIntention: async (cle) => {
      const l = await prisma.contentIntention.findUnique({
        where: { requeteNormalisee: cle },
        select: { requeteNormalisee: true, etat: true, pageProprietaire: true, source: true },
      });
      return l;
    },
    voisins: voisinsReels,
    testerLien: (chemin) =>
      testerLienSite(urlSite(), chemin, ((u, init) => fetch(u, init)) as FetchLien),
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
