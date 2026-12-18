/**
 * Porte qualité B06 : vecteurs Voyage des contenus EN FILE, calculés PAR LOTS.
 *
 * Un contenu en file n'a pas de vecteur en base (pas encore publié). Avant : un appel Voyage par
 * contenu, d'où une borne à 15. Maintenant : un appel pour plusieurs textes (lots de
 * `TAILLE_LOT`), et un cache en mémoire (clé = SHA-256 du texte envoyé) : un texte déjà
 * vectorisé n'est jamais renvoyé à Voyage tant que le processus vit. Aucune table, aucune
 * migration. Le cache est borné (`CACHE_MAX`, vidé au plafond).
 *
 * Contrat « tout ou rien » : si UN SEUL vecteur manque (lot refusé, réponse incomplète, clé
 * absente, coupure d'urgence), la fonction lève. La porte reste « indisponible » : jamais un
 * « ok » calculé sur une partie de la file.
 */

import { createHash } from "node:crypto";
import { readKillSwitchFailSafe } from "@/server/content-gen/config-store";
import { embedVoyageBatch, VOYAGE_EMBEDDING_DIMENSION } from "./dedup/voyage-embedder";

/** Textes par appel Voyage (plafond API 128 ; 64 garde chaque requête loin des limites de jetons). */
export const TAILLE_LOT = 64;
/**
 * Au plafond, le cache est vidé (≈ 8 Ko par vecteur : 7 000 ≈ 56 Mo). Doit rester ≥
 * 2 × (FAQ_MAX + FILE_MAX) de porte-qualite-contexte-reel-io.ts (verrouillé par un test).
 */
export const CACHE_MAX = 7000;

/**
 * Textes envoyés à Voyage au plus, par démarrage du processus, pour la comparaison de la FAQ (le
 * cache repart vide à chaque mise en ligne : jusqu'à 3 000 textes sinon). Les envois de la file
 * comptent mais ne sont jamais refusés : seule la FAQ (alerte seulement) subit la borne.
 */
export const EMBEDDINGS_MAX_PAR_DEMARRAGE = 1000;
/**
 * Textes DONT L'ENVOI A ÉTÉ TENTÉ depuis le démarrage (lots refusés ou en panne compris : ils ont coûté
 * un appel). Ne redescend jamais, sauf `__viderCacheVecteursFile` (tests) : c'est une borne de coût.
 */
let envoisTentesDepuisDemarrage = 0;
let plafondEmbeddings = EMBEDDINGS_MAX_PAR_DEMARRAGE;

/** Test uniquement. */
export function __fixerPlafondEmbeddings(n: number): void {
  plafondEmbeddings = n;
}

const cache = new Map<string, ReadonlyArray<number>>();

/** Test uniquement. */
export function __viderCacheVecteursFile(): void {
  cache.clear();
  envoisTentesDepuisDemarrage = 0;
  plafondEmbeddings = EMBEDDINGS_MAX_PAR_DEMARRAGE;
}

const empreinte = (t: string): string => createHash("sha256").update(t).digest("hex");

/** Au plafond, on vide le cache entier (borne simple) : l'appelant garde ses propres vecteurs. */
function memoriser(cle: string, v: ReadonlyArray<number>): void {
  if (cache.size >= CACHE_MAX) cache.clear();
  cache.set(cle, v);
}

/**
 * Vecteur de chaque texte, dans l'ordre. Doublons de texte : un seul envoi. Lève si un vecteur
 * manque ou n'a pas la bonne dimension. Avec `plafonne`, lève aussi si l'envoi dépasserait
 * `EMBEDDINGS_MAX_PAR_DEMARRAGE` textes depuis le démarrage (rien n'est alors envoyé pour ce lot).
 */
export async function vecteursDeLaFile(
  textes: ReadonlyArray<string>,
  options: { readonly plafonne?: boolean } = {},
): Promise<ReadonlyArray<ReadonlyArray<number>>> {
  const cles = textes.map(empreinte);
  const aCalculer = new Map<string, string>(); // clé → texte, sans doublon, hors cache
  const connus = new Map<string, ReadonlyArray<number>>(); // vecteurs de CET appel
  cles.forEach((c, i) => {
    const deja = cache.get(c);
    if (deja) connus.set(c, deja);
    else if (!aCalculer.has(c)) aCalculer.set(c, textes[i]!);
  });

  if (aCalculer.size > 0) {
    const arret = await readKillSwitchFailSafe();
    if (arret.active) throw new Error("coupure d'urgence des embeddings active");
    const entrees = [...aCalculer.entries()];
    for (let i = 0; i < entrees.length; i += TAILLE_LOT) {
      const lot = entrees.slice(i, i + TAILLE_LOT);
      if (options.plafonne && envoisTentesDepuisDemarrage + lot.length > plafondEmbeddings) {
        throw new Error(
          `plafond d'embeddings par démarrage atteint (${plafondEmbeddings} textes) : comparaison incomplète`,
        );
      }
      envoisTentesDepuisDemarrage += lot.length;
      const r = await embedVoyageBatch(lot.map(([, t]) => t));
      if (!r.ok || r.embeddings.length !== lot.length) {
        throw new Error(
          `embedding Voyage indisponible pour la file (lot ${i / TAILLE_LOT + 1}, ${r.ok ? "réponse incomplète" : r.reason})`,
        );
      }
      lot.forEach(([cle], k) => {
        const v = r.embeddings[k];
        if (!v || v.length !== VOYAGE_EMBEDDING_DIMENSION) {
          throw new Error("embedding Voyage indisponible pour la file (vecteur manquant)");
        }
        connus.set(cle, v);
        memoriser(cle, v);
      });
    }
  }

  return cles.map((c) => {
    const v = connus.get(c);
    if (!v) throw new Error("embedding Voyage indisponible pour la file (vecteur manquant)");
    return v;
  });
}
