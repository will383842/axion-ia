/**
 * Porte « à blanc » : juge le TEXTE d'une sortie comme le worker de publication le fera, sans rien
 * déclarer ni écrire. Module PUR : aucune base, aucun réseau, aucune horloge implicite.
 *
 * Seuls les critères qui se jugent sur le texte seul comptent (`CRITERES_TEXTE`) : si l'un est en
 * « echec », le worker retiendra la fiche quel que soit le contexte réel (tout échec est un motif,
 * et la dérogation humaine refuse tout échec). Aucun seuil n'est lu ici autrement que par la porte.
 */

import { extraireApports, lireApportsConserves } from "./apports";
import { LIBELLES_CRITERES } from "./libelles";
import { prixEnCause } from "./criteres/doctrine";
import { decider } from "./decision-unique";
import { contenuDepuisSortie, contexteDepuisEnv } from "./observation";
import { evaluerPorte } from "./porte";
import {
  bornerMetaDescription,
  completerSortiePourPorte,
  estArticleDeBlog,
  garantirLiensInternes,
  type EntreeLien,
} from "./preparer-sortie";
import type { ReglagesPorte } from "./reglages";
import type { VerdictPorte } from "./types";

/** Critères qui se jugent sur le SEUL texte : leur `echec` ne dépend d'aucune source réelle. */
export const CRITERES_TEXTE: ReadonlySet<string> = new Set([
  "B01",
  "B03",
  "B07",
  "B08",
  "B11",
  "B11a",
  "B11b",
  "B11c",
  "B14",
  "B15",
]);
// Exclus volontairement : B05 (intention, base), B06 (voisins, base), B13 (liens testés en HTTP).

export interface EchecTexte {
  readonly id: string;
  readonly raison: string;
}

/**
 * Prépare la sortie EXACTEMENT comme le worker (liens internes, méta-description, métadonnées
 * complétées), sans rien déclarer ni écrire. Renvoie la sortie retouchée (à publier) et la sortie
 * complétée (jugée).
 */
export function preparerSortiePourPorte(
  contentType: string,
  sortie: Record<string, unknown>,
  entreeJob: Record<string, unknown> | null | undefined,
  catalogue: ReadonlyArray<EntreeLien>,
): { readonly retouchee: Record<string, unknown>; readonly jugee: Record<string, unknown> } {
  const retouchee: Record<string, unknown> = { ...sortie };
  // Mêmes conditions que le worker : ces deux retouches ne visent que les articles de blog.
  if (estArticleDeBlog(contentType) && typeof retouchee.bodyHtml === "string") {
    retouchee.bodyHtml = garantirLiensInternes(retouchee.bodyHtml, catalogue);
  }
  if (estArticleDeBlog(contentType) && typeof retouchee.metaDescription === "string") {
    retouchee.metaDescription = bornerMetaDescription(retouchee.metaDescription);
  }
  return { retouchee, jugee: completerSortiePourPorte(retouchee, entreeJob) };
}

/** Échecs des critères texte, dans l'ordre du registre. Vide : la porte ne retiendra pas pour le texte. */
export function echecsTexte(verdict: VerdictPorte): EchecTexte[] {
  if (verdict.motifs.some((m) => m.id === "REGLAGES")) {
    return [{ id: "REGLAGES", raison: "Réglages de la porte illisibles" }];
  }
  return verdict.criteres
    .filter((c) => c.statut === "echec" && CRITERES_TEXTE.has(c.id))
    .map((c) => ({ id: c.id, raison: c.raison ?? "Critère non satisfait." }));
}

/** Juge une sortie à blanc. `inexploitable` : pas de corps lisible, rien à dire (le worker tranchera). */
export function evaluerTexteABlanc(entree: {
  readonly contentType: string;
  readonly sortie: Record<string, unknown>;
  readonly entreeJob: Record<string, unknown> | null | undefined;
  readonly catalogue: ReadonlyArray<EntreeLien>;
  readonly reglages: ReglagesPorte;
  readonly maintenant: Date;
  readonly env: Readonly<Record<string, string | undefined>>;
  /** Approbation par un humain (jamais à la génération) : cf. `ContenuPorte.relectureHumaine`. */
  readonly relectureHumaine?: boolean;
}): {
  readonly echecs: EchecTexte[];
  readonly inexploitable: boolean;
  /** Défauts de forme notés (« À améliorer (non bloquant) : … ») : ne retiennent jamais. */
  readonly notesForme?: ReadonlyArray<string>;
  /** Phrases et montants en cause quand B03 échoue. */
  readonly prix?: ReadonlyArray<{
    readonly phrase: string;
    readonly montants: ReadonlyArray<string>;
  }>;
} {
  const { jugee } = preparerSortiePourPorte(
    entree.contentType,
    entree.sortie,
    entree.entreeJob,
    entree.catalogue,
  );
  const lu = contenuDepuisSortie(entree.contentType, jugee, entree.maintenant);
  if (!lu) return { echecs: [], inexploitable: true };
  const contenu = entree.relectureHumaine === true ? { ...lu, relectureHumaine: true } : lu;
  const contexte = contexteDepuisEnv(entree.reglages, entree.maintenant, entree.env);
  const verdict = evaluerPorte(contenu, contexte);
  // Apport D : la donnée propre n'est pas connue à blanc, B07 n'est pas concluant ; le worker tranchera.
  const corps = typeof jugee.bodyHtml === "string" ? jugee.bodyHtml : "";
  const aUnD = [...lireApportsConserves(jugee.apportsMarques), ...extraireApports(corps)].some(
    (a) => a.type === "D",
  );
  // Décision unique (C50) : la forme est notée, seul le fond retient. Jugée sur les seuls critères du
  // texte (les autres demandent des sources réelles, absentes ici) ; le point final du worker rejoue tout,
  // note comprise (ici la note n'est pas jugée : elle dépend de critères hors texte).
  const motifs = verdict.motifs.filter(
    (m) => (m.id === "REGLAGES" || CRITERES_TEXTE.has(m.id)) && !(aUnD && m.id === "B07"),
  );
  const d = decider(
    {
      ...verdict,
      motifs,
      criteres: verdict.criteres.filter((c) => c.id === "REGLAGES" || CRITERES_TEXTE.has(c.id)),
      verdict: motifs.length === 0 ? "publiable" : verdict.verdict,
      note: entree.reglages.seuilPublication,
    },
    contenu,
    contexte,
  );
  const echecs: EchecTexte[] = d.motifsFond.map((m, i) => {
    const id = d.criteresFond.find((c) => m.startsWith(`${c} : `)) ?? `F${i}`;
    return { id, raison: m.startsWith(`${id} : `) ? m.slice(id.length + 3) : m };
  });
  const prix = echecs.some((e) => e.id === "B03") ? prixEnCause(contenu) : [];
  return {
    echecs,
    inexploitable: false,
    notesForme: d.notesForme,
    ...(prix.length > 0 ? { prix } : {}),
  };
}

const LIMITE = 600;
const FIN = " Corrigez le texte (bouton « Demander des modifications ») puis approuvez de nouveau.";

/** « Retenue par la porte qualité : B07, B11. B07 (apport original) : … » (≤ 600 car. hors consigne finale). */
export function messageRetenue(echecs: ReadonlyArray<EchecTexte>): string {
  const entete = `Retenue par la porte qualité : ${echecs.map((e) => e.id).join(", ")}. `;
  const details = echecs
    .map((e) => {
      const l = LIBELLES_CRITERES[e.id];
      return `${e.id}${l ? ` (${l})` : ""} : ${e.raison}`;
    })
    .join(" ; ");
  let texte = entete + details;
  if (texte.length > LIMITE) {
    const coupe = texte.slice(0, LIMITE);
    const dernier = Math.max(coupe.lastIndexOf(" ; "), coupe.lastIndexOf(" "));
    texte = (dernier > entete.length ? coupe.slice(0, dernier) : coupe).trimEnd();
  }
  return texte + FIN;
}

const FIN_RETENUE = " Rien n'est approuvé.";

/**
 * Message de retenue complet. Avec des prix en cause : 600 signes au plus (adresse et cookie de
 * retour), les montants d'abord, puis les phrases et les raisons, coupées entre deux mots.
 */
export function messageAvecPrix(
  echecs: ReadonlyArray<EchecTexte>,
  prix: ReadonlyArray<{ phrase: string; montants: ReadonlyArray<string> }>,
): string {
  if (prix.length === 0) return `${messageRetenue(echecs)}${FIN_RETENUE}`;
  const entete = `Retenue par la porte qualité : ${echecs.map((e) => e.id).join(", ")}. `;
  const place = LIMITE - entete.length - FIN.length - FIN_RETENUE.length;
  const montants = [...new Set(prix.flatMap((p) => p.montants))];
  const liste = (n: number) =>
    `Montants en cause : ${montants.slice(0, n).join(", ")}${
      n < montants.length ? ` et ${montants.length - n} autre(s)` : ""
    }.`;
  let n = montants.length;
  while (n > 1 && liste(n).length > place) n -= 1;
  let texte = `${liste(n)} Dans : ${prix.map((p) => `« ${p.phrase} »`).join(" ; ")}. ${echecs
    .map((e) => `${e.id} : ${e.raison}`)
    .join(" ; ")}`;
  if (texte.length > place) {
    const coupe = texte.slice(0, place - 1);
    texte = `${coupe.slice(0, Math.max(coupe.lastIndexOf(" "), liste(n).length)).trimEnd()}…`;
  }
  return entete + texte + FIN + FIN_RETENUE;
}
