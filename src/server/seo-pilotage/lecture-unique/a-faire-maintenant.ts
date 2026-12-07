/**
 * SOURCE UNIQUE de la liste « À faire maintenant » (lot C4 du plan I, 2026-12-07).
 *
 * Quatre listes d'actions se concurrençaient (pistes SEO, propositions de mise à jour, alerte
 * Telegram d'opportunité, anomalies de l'explorateur). L'écran Visibilité n'en montre qu'UNE :
 * celle-ci, construite UNIQUEMENT depuis la vue « Aujourd'hui » (`construireAujourdhui`), qui
 * rend déjà « source illisible » plutôt qu'un faux « tout va bien ».
 *
 * Fonction PURE : aucune lecture, aucune écriture.
 */
import type { VueAujourdhui } from "../ecran/aujourdhui";

/** Trois lignes au plus : au-delà, ce n'est plus une liste de ce qu'il faut faire maintenant. */
export const MAX_LIGNES_A_FAIRE = 3;

export interface LigneAFaire {
  readonly id: string;
  readonly nature: "probleme" | "a_valider";
  readonly texte: string;
  readonly lien: { readonly onglet: string; readonly texte: string } | null;
}

export interface AFaireMaintenant {
  /** Les premières lignes (problèmes d'abord, puis textes à valider). */
  readonly lignes: ReadonlyArray<LigneAFaire>;
  /** Combien d'autres lignes attendent (affiché « et N autres »). */
  readonly autres: number;
  /** Une section à valider illisible : on ne dit jamais « rien à faire ». */
  readonly incomplet: boolean;
}

export function construireAFaireMaintenant(
  vue: Pick<VueAujourdhui, "problemes" | "aValider">,
  max: number = MAX_LIGNES_A_FAIRE,
): AFaireMaintenant {
  const toutes: LigneAFaire[] = vue.problemes.map((p) => ({
    id: p.id,
    nature: "probleme",
    texte: p.titre,
    lien: p.lien,
  }));
  if (vue.aValider.etat === "ok") {
    for (const v of vue.aValider.lignes) {
      toutes.push({ id: v.id, nature: "a_valider", texte: v.phrase, lien: v.lien });
    }
  }
  return {
    lignes: toutes.slice(0, max),
    autres: Math.max(0, toutes.length - max),
    incomplet: vue.aValider.etat !== "ok",
  };
}
