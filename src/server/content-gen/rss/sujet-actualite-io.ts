/**
 * F143 — Accès base, Redis et Voyage pour la détection de doublon de sujet des actualités.
 *
 * Tout est fail-soft : une base ou un fournisseur de vecteurs en panne ne doit JAMAIS bloquer la
 * veille ni la rédaction (on retombe sur le secours lexical, ou on ne filtre pas).
 * Aucune écriture dans l'`inputPayload` d'un job existant : les vecteurs des anciens jobs sont
 * gardés dans Redis (`rss-sujet:<jobId>`, 15 jours).
 */

import { prisma } from "@/lib/prisma";
import { redis } from "@/lib/redis";
import { persistContentGenConfig, readContentGenConfigDirect } from "../config-store";
import {
  decoderEmb,
  encoderEmb,
  extraireEntites,
  detecterMemeSujet,
  extraireEntitesTitre,
  SEUILS_SUJET_ACTU,
  type DoublonSujet,
  type RegleSujet,
  type SujetActu,
} from "./sujet-actualite";

export const CLE_JOURNAL_ECARTES = "rss_doublons_ecartes";
export const MAX_JOURNAL_ECARTES = 200;
export const DELAI_VECTEUR_MS = 5_000;
export const MAX_VECTEURS_ANCIENS_PAR_PASSAGE = 20;
/** Budget de temps par défaut pour les vecteurs des anciens jobs (même logique que le passage RSS). */
export const BUDGET_MS_VECTEURS_ANCIENS = 60_000;
const TTL_CACHE_VECTEUR_S = 15 * 86_400;
const TAKE_CORPUS = 200;

/** Forme rangée dans `inputPayload.sujetCle`. */
export interface SujetCle {
  readonly entitesTitre: ReadonlyArray<string>;
  readonly entites: ReadonlyArray<string>;
  /** Float32 en base64, ou null quand aucun vecteur réel n'a pu être calculé. */
  readonly emb: string | null;
  readonly modele: string;
}

export interface EcarteJournal {
  /** Hash de l'item source (même clé que `rss_items_seen`) : sert à dédupliquer le journal. */
  readonly hash: string;
  readonly date: string;
  readonly titreSource: string;
  readonly site: string;
  readonly lien: string | null;
  readonly avecId: string;
  readonly avecTitre: string;
  readonly regle: RegleSujet;
  readonly score: number;
  readonly degrade: boolean;
}

function chaine(v: unknown): string | null {
  return typeof v === "string" && v.trim().length > 0 ? v.trim() : null;
}

function listeChaines(v: unknown): string[] | null {
  return Array.isArray(v) && v.every((x) => typeof x === "string") ? (v as string[]) : null;
}

export function textePourVecteur(titre: string, resume: string | null | undefined): string {
  return `${titre}\n${(resume ?? "").slice(0, 600)}`.trim();
}

/**
 * Vecteur Voyage d'un item source. `null` si pas de clé (modèle « -stub »), erreur ou délai dépassé
 * (5 s). Le coût réel est inscrit au registre comme le fait `topic-fingerprint`.
 */
export async function vecteurSujet(
  texte: string,
  jobId?: string,
): Promise<{ readonly emb: number[]; readonly modele: string } | null> {
  let minuteur: ReturnType<typeof setTimeout> | undefined;
  try {
    const { generateEmbedding } = await import("@/lib/knowledge/embeddings");
    const emb = await Promise.race([
      generateEmbedding(texte),
      new Promise<never>((_, rejeter) => {
        minuteur = setTimeout(() => rejeter(new Error("délai vecteur dépassé")), DELAI_VECTEUR_MS);
      }),
    ]);
    try {
      const { inscrireCoutEmbedding } = await import("../lib/couts-tiers");
      await inscrireCoutEmbedding({
        ...(jobId ? { jobId } : {}),
        model: emb.model,
        modelVersion: emb.modelVersion,
        tokensUsed: emb.tokensUsed,
      });
    } catch {
      // Un coût non inscrit ne casse rien.
    }
    if (emb.modelVersion.endsWith("-stub")) return null;
    if (!emb.embedding || emb.embedding.length === 0) return null;
    return { emb: Array.from(emb.embedding), modele: `${emb.model}@${emb.modelVersion}` };
  } catch {
    return null;
  } finally {
    if (minuteur) clearTimeout(minuteur);
  }
}

/** Clé de sujet à ranger dans `inputPayload.sujetCle` d'un job NEUF. */
export function construireSujetCle(
  titre: string,
  resume: string | null | undefined,
  vecteur: { readonly emb: ReadonlyArray<number>; readonly modele: string } | null,
): SujetCle {
  return {
    entitesTitre: extraireEntitesTitre(titre, resume ?? ""),
    entites: extraireEntites(titre, resume ?? ""),
    emb: vecteur ? encoderEmb(vecteur.emb) : null,
    modele: vecteur ? vecteur.modele : "aucun",
  };
}

async function vecteurEnCache(jobId: string): Promise<number[] | null> {
  try {
    return decoderEmb(await redis.get(`rss-sujet:${jobId}`));
  } catch {
    return null;
  }
}

async function ranger(jobId: string, emb: ReadonlyArray<number>): Promise<void> {
  try {
    await redis.set(`rss-sujet:${jobId}`, encoderEmb(emb), "EX", TTL_CACHE_VECTEUR_S);
  } catch {
    // Cache perdu : le vecteur sera recalculé au prochain passage.
  }
}

/**
 * Items sources des jobs `blog_from_rss` créés depuis `depuis`, TOUS statuts (un sujet refusé ou
 * annulé ne se rouvre pas). `null` si la base est en erreur : l'appelant continue en lexical seul.
 */
export async function chargerCorpusActus(
  depuis: Date,
  options: {
    readonly exclureJobId?: string;
    readonly avantLe?: Date;
    readonly plafondVecteurs?: number;
    /** Budget de temps (ms) pour calculer les vecteurs manquants ; au-delà, comparaison sans vecteur. */
    readonly budgetMsVecteurs?: number;
  } = {},
): Promise<SujetActu[] | null> {
  let lignes: ReadonlyArray<{
    id: string;
    status: string;
    inputPayload: unknown;
    outputJsonRaw: unknown;
  }>;
  try {
    lignes = await prisma.contentGenJob.findMany({
      where: {
        contentType: "blog_from_rss",
        createdAt: {
          gte: depuis,
          ...(options.avantLe ? { lt: options.avantLe } : {}),
        },
        ...(options.exclureJobId ? { id: { not: options.exclureJobId } } : {}),
        // Un doublon écarté n'est pas un article : il ne doit pas compter dans la saturation (R4).
        // Forme volontairement en OR : `NOT: { status: "cancelled", errorMessage: { startsWith } }`
        // écarte aussi, par la logique NULL de SQL, les jobs annulés dont errorMessage est NULL
        // (annulés à la main), qui sortiraient du corpus et laisseraient recréer leur sujet.
        OR: [
          { status: { not: "cancelled" } },
          { errorMessage: null },
          { NOT: { errorMessage: { startsWith: "Doublon de sujet" } } },
        ],
      },
      select: { id: true, status: true, inputPayload: true, outputJsonRaw: true },
      orderBy: { createdAt: "desc" },
      take: TAKE_CORPUS,
    });
  } catch {
    return null;
  }
  if (!Array.isArray(lignes)) return null;

  let reste = options.plafondVecteurs ?? MAX_VECTEURS_ANCIENS_PAR_PASSAGE;
  const finBudget = Date.now() + (options.budgetMsVecteurs ?? BUDGET_MS_VECTEURS_ANCIENS);
  const sortie: SujetActu[] = [];
  for (const l of lignes) {
    const payload = (l.inputPayload ?? {}) as Record<string, unknown>;
    const sortieIa = (l.outputJsonRaw ?? {}) as Record<string, unknown>;
    const titre = chaine(payload["rssTitle"]) ?? chaine(sortieIa["title"]);
    if (!titre) continue;
    const resume = chaine(payload["rssDescription"])?.slice(0, 600) ?? "";
    const cle = (payload["sujetCle"] ?? null) as Record<string, unknown> | null;

    let emb = cle ? decoderEmb(cle["emb"]) : null;
    if (!emb) emb = await vecteurEnCache(l.id);
    if (!emb && reste > 0 && Date.now() < finBudget) {
      reste--;
      const v = await vecteurSujet(textePourVecteur(titre, resume), l.id);
      if (v) {
        emb = v.emb;
        await ranger(l.id, v.emb);
      }
    }

    const entites = (cle && listeChaines(cle["entites"])) || extraireEntites(titre, resume);
    const entitesTitre =
      (cle && listeChaines(cle["entitesTitre"])) || extraireEntitesTitre(titre, resume);
    const nomSite = chaine(payload["rssSourceName"]);
    sortie.push({
      id: l.id,
      titreSource: titre,
      entites,
      entitesTitre,
      emb,
      source: l.status === "published" ? "publie" : "en_file",
      ...(nomSite ? { nomSite } : {}),
    });
  }
  return sortie;
}

/** Début de la fenêtre de comparaison (14 jours). */
export function debutFenetreSujets(maintenant: number = Date.now()): Date {
  return new Date(maintenant - SEUILS_SUJET_ACTU.FENETRE_JOURS * 86_400_000);
}

/**
 * Ajoute les écartés au journal `rss_doublons_ecartes` : file FIFO de 200, dédupliquée par hash
 * d'item. Fail-soft (le journal ne doit jamais faire échouer un passage).
 */
export async function journaliserEcartes(entrees: ReadonlyArray<EcarteJournal>): Promise<void> {
  if (entrees.length === 0) return;
  try {
    const existant = await readContentGenConfigDirect<ReadonlyArray<EcarteJournal>>(
      CLE_JOURNAL_ECARTES,
      [],
    );
    const base = Array.isArray(existant) ? existant : [];
    const vus = new Set(base.map((e) => e.hash));
    const ajouts: EcarteJournal[] = [];
    for (const e of entrees) {
      if (vus.has(e.hash)) continue;
      vus.add(e.hash);
      ajouts.push(e);
    }
    if (ajouts.length === 0) return;
    const fusion = [...base, ...ajouts].slice(-MAX_JOURNAL_ECARTES);
    await persistContentGenConfig(
      CLE_JOURNAL_ECARTES,
      fusion,
      "rss-fetch-worker",
      "Actualités écartées pour doublon de sujet (F143)",
    );
  } catch (err) {
    console.warn(
      "[rss-sujet] journal des écartés non écrit:",
      err instanceof Error ? err.message : String(err),
    );
  }
}

/**
 * Seconde garde, juste AVANT la rédaction payante : l'actualité est-elle le même sujet qu'un job
 * créé AVANT elle ? Réutilise la clé de sujet de son `inputPayload` (aucun nouvel appel Voyage).
 * `null` si pas de titre source, corpus illisible ou aucun jumeau. Ne lève jamais.
 */
export async function chercherDoublonActualite(
  inputPayload: Record<string, unknown>,
  job: { readonly id: string; readonly creeLe: Date },
  options: { readonly plafondVecteurs?: number } = {},
): Promise<DoublonSujet | null> {
  try {
    const titre = chaine(inputPayload["rssTitle"]);
    if (!titre) return null;
    const resume = chaine(inputPayload["rssDescription"])?.slice(0, 600) ?? "";
    const corpus = await chargerCorpusActus(debutFenetreSujets(), {
      exclureJobId: job.id,
      avantLe: job.creeLe,
      ...(options.plafondVecteurs !== undefined
        ? { plafondVecteurs: options.plafondVecteurs }
        : {}),
    });
    if (!corpus || corpus.length === 0) return null;
    const cle = (inputPayload["sujetCle"] ?? null) as Record<string, unknown> | null;
    return detecterMemeSujet(
      {
        titreSource: titre,
        entites: (cle && listeChaines(cle["entites"])) || extraireEntites(titre, resume),
        entitesTitre:
          (cle && listeChaines(cle["entitesTitre"])) || extraireEntitesTitre(titre, resume),
        emb: cle ? decoderEmb(cle["emb"]) : null,
      },
      corpus,
    );
  } catch {
    return null;
  }
}

/** Phrase lisible du motif d'écart, pour la console et le journal de l'étape. */
export function motifDoublonActualite(d: DoublonSujet): string {
  const pct = `${Math.round(d.score * 100)} %`;
  const regle: Record<DoublonSujet["regle"], string> = {
    meme_annonce: "même annonce",
    meme_acteur: "même acteur, même annonce",
    secours_lexical: "titres très proches (sans analyse sémantique)",
    saturation_acteur: "déjà assez d'actualités sur ce sujet récemment",
  };
  return `Doublon de sujet (avant rédaction) : même sujet que « ${d.avec.titreSource} » (${regle[d.regle]}, ${pct})`;
}

/** Écartés des 14 derniers jours, le plus récent d'abord (console). Lève si la base est en erreur. */
export async function lireEcartesRecents(
  maintenant: number = Date.now(),
): Promise<EcarteJournal[]> {
  const journal = await readContentGenConfigDirect<ReadonlyArray<EcarteJournal>>(
    CLE_JOURNAL_ECARTES,
    [],
  );
  const depuis = debutFenetreSujets(maintenant).getTime();
  return (Array.isArray(journal) ? journal : [])
    .filter((e) => new Date(e.date).getTime() >= depuis)
    .reverse();
}
