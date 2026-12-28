// Campagne « à titres » (Journée IA) : règles PURES, sans base ni Next.

import { slugify } from "@/lib/slug";
import { refuserH1Impose } from "@/server/content-gen/shared/titre-longueurs";

export const TITRES_MAX = 50;
export const OFFRE_JOURNEE_IA = "Journée IA";

export const MESSAGE_TITRES_INVALIDES =
  "Cette campagne n'a pas de liste de titres valide : ouvrez « Lancer » dans la console et corrigez les titres. Rien n'est lancé.";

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
    const longueur = refuserH1Impose("blog_from_title", titre);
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

/**
 * Lancement et reprise : une campagne qui a une clé doit avoir une liste conforme, une durée fixe
 * et autant d'articles prévus que de titres. `null` = rien à refuser.
 */
export function refusTitres(
  etat: EtatTitres,
  c: { readonly durationMode: string; readonly totalTargetCount: number },
): string | null {
  if (etat.etat === "absente") return null;
  if (
    etat.etat === "invalide" ||
    problemesTitres(etat.liste.titres).length > 0 ||
    c.durationMode !== "fixed" ||
    c.totalTargetCount !== etat.liste.titres.length
  ) {
    return MESSAGE_TITRES_INVALIDES;
  }
  return null;
}
