/**
 * Anti-doublon du tirage des sujets de CAMPAGNE (C31).
 *
 * Réutilise tel quel le contrôle de la chaîne plan 365 / liste 2027
 * (`quality/garde-doublon-sujet` : titre proche, mots communs, mot-clé dans le slug) : aucun nouvel
 * algorithme, aucun appel modèle, aucune migration. Le corpus comparé est celui de la chaîne :
 * articles publiés + jobs en file (`plan-365/controle-doublon-io`) + les titres de la liste 2027
 * (`TITRES_2027_PRIORITE`, la source que la chaîne lit pour cette liste).
 *
 * Échec OUVERT : une lecture qui échoue donne un corpus partiel (journalisé), jamais un tirage
 * bloqué. Lecture mise en cache 60 s (plusieurs tirages se suivent dans le même processus).
 */

import { lireArticlesPublies, lireContenusEnFile } from "../plan-365/controle-doublon-io";
import { TITRES_2027_PRIORITE } from "../plan-365/titres-2027-donnees";
import {
  detecterDoublonSujet,
  type ContenuExistant,
  type DoublonDetecte,
} from "../quality/garde-doublon-sujet";

const DUREE_CACHE_MS = 60_000;

/** Titres de la liste 2027 : un sujet de campagne trop proche d'un de ces titres cède la place. */
export function corpusTitres2027(): ReadonlyArray<ContenuExistant> {
  return TITRES_2027_PRIORITE.map((s) => ({
    titre: s.question,
    // Le slug du plan n'est pas encore publié : jamais lu par la règle 3 (slug vide).
    slug: "",
    source: "en_file" as const,
  }));
}

let cache: { corpus: ReadonlyArray<ContenuExistant>; expire: number } | null = null;

/** Remet le cache à zéro : tests uniquement. */
export function __reinitialiserCorpusCampagne(): void {
  cache = null;
}

/** Corpus de comparaison. `jobId` : le job qui tire son sujet ne se compare pas à lui-même. */
export async function chargerCorpusCampagne(
  jobId?: string,
): Promise<ReadonlyArray<ContenuExistant>> {
  if (process.env.DATABASE_URL?.includes("stub.invalid")) return corpusTitres2027();
  if (cache && cache.expire > Date.now() && !jobId) return cache.corpus;
  let publies: ReadonlyArray<{ titre: string; slug: string }> = [];
  let enFile: ReadonlyArray<{ titre: string; slug: string }> = [];
  try {
    [publies, enFile] = await Promise.all([
      lireArticlesPublies(),
      lireContenusEnFile(jobId ? { exclureJobId: jobId } : {}),
    ]);
  } catch (e) {
    console.warn(
      JSON.stringify({
        event: "keyword_doublon_campagne_lecture_echec",
        message: "Lecture du corpus anti-doublon impossible : contrôle partiel (titres 2027 seuls)",
        erreur: e instanceof Error ? e.message : String(e),
        timestamp: new Date().toISOString(),
      }),
    );
    return corpusTitres2027();
  }
  const corpus: ContenuExistant[] = [
    ...publies.map((p) => ({ ...p, source: "publie" as const })),
    ...enFile.map((p) => ({ ...p, source: "en_file" as const })),
    ...corpusTitres2027(),
  ];
  if (!jobId) cache = { corpus, expire: Date.now() + DUREE_CACHE_MS };
  return corpus;
}

/** Premier doublon d'un sujet de campagne dans le corpus, ou `null`. Ne lève jamais. */
export function doublonDeCampagne(
  sujet: string,
  corpus: ReadonlyArray<ContenuExistant>,
): DoublonDetecte | null {
  if (corpus.length === 0) return null;
  // Pas de `motCle` : la règle 3 (mot-clé contenu dans un slug publié) écarterait tout mot-clé
  // court (« audit IA » vs `audit-ia-pme`) et viderait le vivier. Seules les règles 1 et 2
  // (titre proche, mots communs) s'appliquent aux mots-clés de campagne.
  return detecterDoublonSujet({ titre: sujet }, corpus);
}
