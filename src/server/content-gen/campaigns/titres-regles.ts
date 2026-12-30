// Campagne « à titres » (Journée IA) : règles PURES, sans base ni Next.

import { slugify } from "@/lib/slug";
import { levenshteinSimilarity } from "@/server/content-gen/quality/similarite-titres";
import { LONGUEUR_TITRE, refuserH1Impose } from "@/server/content-gen/shared/titre-longueurs";

export const TITRES_MAX = 50;
export const OFFRE_JOURNEE_IA = "Journée IA";

export const MESSAGE_TITRES_INVALIDES =
  "Cette campagne n'a pas de liste de titres valide : ouvrez « Lancer » dans la console et corrigez les titres. Rien n'est lancé.";

const MESSAGE_TITRES_INVALIDES_REPRISE =
  "La liste de titres de cette campagne n'est pas valide et ne se modifie plus : créez une nouvelle campagne avec les titres restants. Rien n'est repris.";

export interface ListeTitres {
  readonly offre: string | null;
  readonly titres: ReadonlyArray<string>;
}

/** `absente` : aucune clé, campagne ordinaire. `invalide` : clé présente mais illisible. */
export type EtatTitres =
  | { readonly etat: "absente" }
  | { readonly etat: "invalide" }
  | { readonly etat: "ok"; readonly liste: ListeTitres };

/**
 * Pré-filtre seulement : une campagne à titres se reconnaît à sa CLÉ, jamais à ses poids. Mais
 * seule une campagne `blog_from_title` à 100 % peut en avoir une : inutile de la chercher ailleurs.
 */
export function poidsBlogFromTitreSeul(c: { contentTypeWeights: unknown }): boolean {
  const poids = c.contentTypeWeights;
  if (typeof poids !== "object" || poids === null) return false;
  const actifs = Object.entries(poids as Record<string, unknown>).filter(
    ([, w]) => typeof w === "number" && w > 0,
  );
  return actifs.length === 1 && actifs[0]![0] === "blog_from_title";
}

export interface ProblemeTitre {
  /** Rang dans la liste, à partir de 1 ; 0 = la liste entière. */
  readonly ligne: number;
  readonly titre: string;
  readonly message: string;
}

export function problemesTitres(titres: ReadonlyArray<string>): ReadonlyArray<ProblemeTitre> {
  if (titres.length === 0) {
    return [{ ligne: 0, titre: "", message: "Ajoutez au moins un titre." }];
  }
  const problemes: ProblemeTitre[] = [];
  if (titres.length > TITRES_MAX) {
    problemes.push({
      ligne: 0,
      titre: "",
      message: `${TITRES_MAX} titres au plus par campagne : retirez-en ${titres.length - TITRES_MAX}.`,
    });
  }
  const vus = new Map<string, number>();
  titres.forEach((titre, i) => {
    const ligne = i + 1;
    // Message propre à l'écran : celui de la règle commune tutoie et parle technique.
    const { min, max } = LONGUEUR_TITRE.h1;
    const longueur =
      refuserH1Impose("blog_from_title", titre) === null
        ? null
        : `Ce titre fait ${titre.trim().length} caractères : il en faut de ${min} à ${max}. Reformulez-le en une phrase entière.`;
    if (titre.trim() === "") problemes.push({ ligne, titre, message: "Ce titre est vide." });
    else if (longueur !== null) problemes.push({ ligne, titre, message: longueur });
    const cle = slugify(titre, { maxLen: 200 });
    const deja = vus.get(cle);
    if (deja !== undefined) {
      problemes.push({ ligne, titre, message: `Ce titre est en double (ligne ${deja}).` });
    } else vus.set(cle, ligne);
  });
  return problemes;
}

/** Au-delà, le worker annule le second titre sans dépense (même seuil que `checkDedup`). */
const SEUIL_RESSEMBLANCE = 0.85;

/**
 * Paires de titres très proches, mais pas identiques au sens de `problemesTitres` : signalées, sans
 * bloquer. `ligne` est la seconde, `avec` la première.
 */
export function ressemblancesTitres(
  titres: ReadonlyArray<string>,
): ReadonlyArray<{ readonly ligne: number; readonly avec: number }> {
  const paires: Array<{ ligne: number; avec: number }> = [];
  // Au-delà de la limite de lancement, la liste est refusée : inutile de tout comparer.
  const liste = titres.slice(0, TITRES_MAX);
  const cles = liste.map((t) => slugify(t, { maxLen: 200 }));
  for (let i = 1; i < liste.length; i++) {
    const j = liste
      .slice(0, i)
      .findIndex(
        (autre, k) =>
          cles[k] !== cles[i] && levenshteinSimilarity(autre, liste[i]!) >= SEUIL_RESSEMBLANCE,
      );
    if (j >= 0) paires.push({ ligne: i + 1, avec: j + 1 });
  }
  return paires;
}

/**
 * Lancement et reprise : une campagne qui a une clé doit avoir une liste conforme, une durée fixe
 * et autant d'articles prévus que de titres. `null` = rien à refuser.
 */
export function refusTitres(
  etat: EtatTitres,
  c: {
    readonly durationMode: string;
    readonly totalTargetCount: number;
    readonly status?: string;
  },
): string | null {
  if (etat.etat === "absente") return null;
  if (
    etat.etat === "invalide" ||
    problemesTitres(etat.liste.titres).length > 0 ||
    c.durationMode !== "fixed" ||
    c.totalTargetCount !== etat.liste.titres.length
  ) {
    // En pause, les titres ne se modifient plus : le message dit quoi faire.
    return c.status === "paused" ? MESSAGE_TITRES_INVALIDES_REPRISE : MESSAGE_TITRES_INVALIDES;
  }
  return null;
}
