/**
 * SOURCE UNIQUE de la liste « À faire maintenant » (lot C4 du plan I, 2026-12-07).
 *
 * Quatre listes d'actions se concurrençaient (pistes SEO, propositions de mise à jour, alerte
 * Telegram d'opportunité, anomalies de l'explorateur). L'écran Visibilité n'en montre qu'UNE :
 * celle-ci, construite UNIQUEMENT depuis la vue « Aujourd'hui » (`construireAujourdhui`), qui
 * rend déjà « source illisible » plutôt qu'un faux « tout va bien ».
 *
 * G5 : les pistes d'amélioration y entrent classées par valeur prospects (`opportunites-valeur.ts`),
 * après les problèmes et les textes à valider ; la meilleure garde toujours une ligne (sinon trois
 * problèmes la cacheraient à jamais derrière « et N autres »).
 *
 * Fonction PURE : aucune lecture, aucune écriture.
 */
import type { VueAujourdhui } from "../ecran/aujourdhui";
import type { OpportunitePageValeur } from "./opportunites-valeur";

/** Trois lignes au plus : au-delà, ce n'est plus une liste de ce qu'il faut faire maintenant. */
export const MAX_LIGNES_A_FAIRE = 3;
/** Même seuil des petits nombres que l'onglet Prospects. */
const SEUIL_PETITS_NOMBRES = 3;

export interface LigneAFaire {
  readonly id: string;
  readonly nature: "probleme" | "a_valider" | "opportunite";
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
  /** Les pistes n'ont pas pu être classées (source illisible) : jamais un classement par défaut. */
  readonly opportunitesIllisibles: boolean;
}

const pluriel = (n: number): string => (n > 1 ? "s" : "");
const nf = new Intl.NumberFormat("fr-FR");

/** Phrase d'une page à pistes : valeur estimée si G3 en a une, sinon les seuls affichages (jamais mêlés). */
export function phraseOpportunite(o: OpportunitePageValeur): string {
  const pistes = `${o.nbPistes} piste${pluriel(o.nbPistes)} d'amélioration`;
  if (o.prospectsEstimes !== null) {
    const n = Math.round(o.prospectsEstimes);
    const valeur =
      n < SEUIL_PETITS_NOMBRES ? "moins de 3 prospects" : `≈ ${nf.format(n)} prospects`;
    return `${o.chemin} : ${pistes}, ${valeur} en jeu (estimé).`;
  }
  if (o.affichagesZone > 0) {
    return `${o.chemin} : ${pistes}, ${nf.format(o.affichagesZone)} affichages en position 5 à 20 (valeur en prospects non estimée).`;
  }
  return `${o.chemin} : ${pistes}.`;
}

export function construireAFaireMaintenant(
  vue: Pick<VueAujourdhui, "problemes" | "aValider">,
  max: number = MAX_LIGNES_A_FAIRE,
  /** Pages à pistes déjà classées par valeur ; `null` = illisible, absent = non chargé. */
  opportunites?: ReadonlyArray<OpportunitePageValeur> | null,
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
  const pistes: LigneAFaire[] = (opportunites ?? []).map((o) => ({
    id: `opportunite-${o.chemin}`,
    nature: "opportunite",
    texte: phraseOpportunite(o),
    lien: { onglet: "equipe", texte: "Voir les pistes" },
  }));
  const total = toutes.length + pistes.length;
  let lignes = [...toutes, ...pistes].slice(0, max);
  // La meilleure piste garde une ligne : elle remplace la dernière du reste si tout est pris.
  if (pistes.length > 0 && !lignes.some((l) => l.nature === "opportunite") && max > 0) {
    lignes = [...lignes.slice(0, max - 1), pistes[0]!];
  }
  return {
    lignes,
    autres: Math.max(0, total - lignes.length),
    incomplet: vue.aValider.etat !== "ok",
    opportunitesIllisibles: opportunites === null,
  };
}
