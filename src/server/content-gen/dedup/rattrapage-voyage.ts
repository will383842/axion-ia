/**
 * Rattrapage des vecteurs Voyage des articles PUBLIÉS (`articles.embedding_voyage`, voyage-3,
 * 1024 dim), pour que la comparaison sémantique de la porte (B06) voie tout le corpus : un seul
 * article publié sans vecteur rend B06 « indisponible » (corpus incomplet).
 *
 * Commande (voir `rattraper-voyage.ts`) : ESSAI À BLANC par défaut (compte, estime le coût, n'appelle
 * ni Voyage ni la base en écriture). `--ecrire` vectorise par lots et n'écrit que les colonnes
 * encore NULL : idempotent, relançable. Respecte la coupure d'urgence. PUR (ports injectés).
 */

import { buildVoyageEmbeddingText } from "./texte-a-vectoriser";
import { VOYAGE_EMBEDDING_DIMENSION } from "./voyage-embedder";

export const LOT_VOYAGE = 20;
export const MAX_PAR_COMMANDE = 2000;
/** Prix indicatif voyage-3 (USD par million de tokens) : à VÉRIFIER sur la grille Voyage ; surchargeable. */
export const PRIX_USD_PAR_MILLION_DEFAUT = 0.06;
/** Français : ~3 caractères par token (estimation prudente, le compteur réel est rendu par l'API). */
const CARACTERES_PAR_TOKEN = 3;

export interface ArticleARattraper {
  readonly id: string;
  readonly title: string;
  readonly metaDescription: string | null;
  readonly bodyText: string | null;
  readonly bodyHtml: string | null;
}

export type LotVoyage =
  | {
      readonly ok: true;
      readonly embeddings: ReadonlyArray<ReadonlyArray<number>>;
      readonly tokensUsed: number;
    }
  | { readonly ok: false; readonly raison: string; readonly status?: number };

export interface PortsRattrapage {
  readonly cleDisponible: () => boolean;
  readonly coupureActive: () => Promise<boolean>;
  /** Articles publiés dont `embedding_voyage` est NULL, du plus récent au plus ancien. */
  readonly candidats: (max: number) => Promise<ReadonlyArray<ArticleARattraper>>;
  readonly embedLot: (textes: ReadonlyArray<string>) => Promise<LotVoyage>;
  /** Articles publiés SANS traduction fr exploitable : jamais vectorisés ici, mais B06 les compte. */
  readonly sansTraduction: () => Promise<ReadonlyArray<string>>;
  /** UPDATE … WHERE embedding_voyage IS NULL : `false` si la ligne n'a rien pris. */
  readonly ecrire: (id: string, vecteur: ReadonlyArray<number>) => Promise<boolean>;
}

export function estimerCoutVoyage(
  caracteres: number,
  prixParMillion: number = PRIX_USD_PAR_MILLION_DEFAUT,
): { tokens: number; usd: number } {
  const tokens = Math.ceil(caracteres / CARACTERES_PAR_TOKEN);
  return { tokens, usd: (tokens / 1_000_000) * prixParMillion };
}

export type IssueRattrapage = "essai" | "fait" | "rien_a_faire" | "interrompu" | "refuse";

export interface RapportRattrapage {
  readonly issue: IssueRattrapage;
  readonly candidats: number;
  readonly ecrits: number;
  readonly erreurs: number;
  readonly tokensEstimes: number;
  readonly coutEstimeUsd: number;
  readonly tokensReels: number;
  readonly motif: string | null;
  /** Articles publiés sans traduction fr : à traiter à la main (B06 reste « indisponible » tant qu'il en reste). */
  readonly sansTraduction: ReadonlyArray<string>;
  /** Articles écartés (refusés par Voyage un par un) : identifiants. */
  readonly refuses: ReadonlyArray<string>;
}

const texteDe = (a: ArticleARattraper): string =>
  buildVoyageEmbeddingText({
    title: a.title,
    metaDescription: a.metaDescription,
    bodyText: a.bodyText,
    bodyHtml: a.bodyHtml,
  });

export async function rattraperVecteursVoyage(
  ports: PortsRattrapage,
  opts: { readonly ecrire: boolean; readonly max: number; readonly prixParMillion?: number },
): Promise<RapportRattrapage> {
  const base = {
    candidats: 0,
    ecrits: 0,
    erreurs: 0,
    tokensEstimes: 0,
    coutEstimeUsd: 0,
    tokensReels: 0,
    sansTraduction: [] as ReadonlyArray<string>,
    refuses: [] as ReadonlyArray<string>,
  };
  if (opts.ecrire && !ports.cleDisponible()) {
    return { ...base, issue: "refuse", motif: "VOYAGE_API_KEY absente" };
  }
  if (opts.ecrire && (await ports.coupureActive())) {
    return { ...base, issue: "refuse", motif: "coupure d'urgence des embeddings active" };
  }
  const max = Math.max(1, Math.min(opts.max, MAX_PAR_COMMANDE));
  const articles = await ports.candidats(max);
  const sansTraduction = await ports.sansTraduction();
  if (articles.length === 0) {
    return {
      ...base,
      sansTraduction,
      issue: sansTraduction.length === 0 ? "rien_a_faire" : "interrompu",
      motif:
        sansTraduction.length === 0
          ? null
          : `${sansTraduction.length} article(s) publié(s) sans traduction fr : B06 reste « indisponible » tant qu'ils n'ont pas de vecteur (à traiter à la main)`,
    };
  }
  const textes = articles.map(texteDe);
  const est = estimerCoutVoyage(
    textes.reduce((n, t) => n + t.length, 0),
    opts.prixParMillion,
  );
  const avecEstimation = {
    ...base,
    sansTraduction,
    candidats: articles.length,
    tokensEstimes: est.tokens,
    coutEstimeUsd: est.usd,
  };
  if (!opts.ecrire) return { ...avecEstimation, issue: "essai", motif: null };

  let ecrits = 0;
  let erreurs = 0;
  let tokensReels = 0;
  const refuses: string[] = [];
  const arret = (motif: string): RapportRattrapage => ({
    ...avecEstimation,
    ecrits,
    erreurs,
    tokensReels,
    refuses,
    issue: "interrompu",
    motif,
  });
  const poser = async (id: string, v: ReadonlyArray<number> | undefined): Promise<void> => {
    if (!v || v.length !== VOYAGE_EMBEDDING_DIMENSION) {
      erreurs++;
      return;
    }
    if (await ports.ecrire(id, v)) ecrits++;
    else erreurs++;
  };
  for (let i = 0; i < articles.length; i += LOT_VOYAGE) {
    if (i > 0 && (await ports.coupureActive())) return arret("coupure d'urgence");
    const lot = articles.slice(i, i + LOT_VOYAGE);
    const tl = textes.slice(i, i + LOT_VOYAGE);
    const out = await ports.embedLot(tl);
    if (!out.ok) {
      const st = out.status;
      // Clé refusée ou quota : inutile d'insister (comme le rattrapage nocturne).
      if (st === 401 || st === 403 || st === 429) {
        return arret(
          `Voyage : ${out.raison} ${st} (arrêt ; relancer plus tard, la commande reprend sur les colonnes encore NULL)`,
        );
      }
      // Autre refus du lot : un seul article fautif le fait échouer. Article par article, on écarte le fautif.
      if (lot.length > 1) {
        for (let k = 0; k < lot.length; k++) {
          const seul = await ports.embedLot([tl[k]!]);
          if (seul.ok) {
            tokensReels += seul.tokensUsed;
            await poser(lot[k]!.id, seul.embeddings[0]);
          } else if (seul.status === 401 || seul.status === 403 || seul.status === 429) {
            return arret(`Voyage : ${seul.raison} ${seul.status} (arrêt)`);
          } else {
            refuses.push(lot[k]!.id);
            erreurs++;
          }
        }
        continue;
      }
      refuses.push(lot[0]!.id);
      erreurs++;
      continue;
    }
    tokensReels += out.tokensUsed;
    for (let k = 0; k < lot.length; k++) await poser(lot[k]!.id, out.embeddings[k]);
  }
  return {
    ...avecEstimation,
    ecrits,
    erreurs,
    tokensReels,
    refuses,
    issue: "fait",
    motif:
      refuses.length > 0 || sansTraduction.length > 0
        ? "des articles restent sans vecteur (voir ci-dessous) : B06 reste « indisponible » tant qu'il en reste"
        : null,
  };
}

export function lireArgumentsRattrapage(
  argv: ReadonlyArray<string>,
): { ecrire: boolean; max: number } | string {
  let ecrire = false;
  let max = MAX_PAR_COMMANDE;
  for (const a of argv) {
    if (a === "--ecrire") ecrire = true;
    else if (a.startsWith("--max=")) {
      const n = Number(a.slice(6));
      if (!Number.isInteger(n) || n < 1 || n > MAX_PAR_COMMANDE) {
        return `--max doit être un entier entre 1 et ${MAX_PAR_COMMANDE}`;
      }
      max = n;
    } else return `argument inconnu : ${a}`;
  }
  return { ecrire, max };
}

export function formaterRapportRattrapage(r: RapportRattrapage): string {
  const titre: Record<IssueRattrapage, string> = {
    essai: "ESSAI À BLANC (rien d'appelé ni d'écrit, ajouter --ecrire)",
    fait: "RATTRAPAGE TERMINÉ",
    rien_a_faire: "RIEN À FAIRE : tous les articles publiés ont leur vecteur Voyage",
    interrompu: "INTERROMPU (relancer : reprend où il s'est arrêté)",
    refuse: "REFUSÉ (rien d'appelé)",
  };
  const l = [titre[r.issue]];
  if (r.candidats > 0) {
    l.push(
      `· articles sans vecteur Voyage : ${r.candidats}`,
      `· coût estimé : ~${r.tokensEstimes} tokens, ~${r.coutEstimeUsd.toFixed(4)} USD (estimation, prix voyage-3 indicatif)`,
    );
  }
  if (r.issue === "fait" || r.issue === "interrompu") {
    l.push(`· écrits : ${r.ecrits} · erreurs : ${r.erreurs} · tokens réels : ${r.tokensReels}`);
  }
  if (r.motif) l.push(`· ${r.motif}`);
  if (r.refuses.length > 0) l.push(`· refusés par Voyage (à examiner) : ${r.refuses.join(", ")}`);
  if (r.sansTraduction.length > 0) {
    l.push(`· publiés SANS traduction fr (jamais vectorisés ici) : ${r.sansTraduction.join(", ")}`);
  }
  return l.join("\n");
}
