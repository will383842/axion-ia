/**
 * « Publier malgré les réserves » (décision de Will, 2026-12-06) : module PUR et léger.
 *
 * Un contenu en relecture dont la vérification des faits a des RÉSERVES (aucune affirmation
 * contredite, une ou plusieurs non vérifiées) peut être publié par un super_admin, avec un motif
 * écrit. La dérogation passe par un MARQUEUR explicite (`derogationReserves`) dans la sortie du job
 * (JSON existant : aucune migration). Elle ne simule JAMAIS une preuve réussie : `factCheckClaudePasse`
 * n'est jamais posé ici. Le point final (`appliquerPointFinal`) relit le marqueur, le recoupe avec la
 * barrière réellement enregistrée et le texte actuel, et le consigne dans le verdict.
 *
 * Ne lève jamais. Aucun accès base : les écritures sont dans l'action console et le port du dépôt.
 */

import { createHash } from "node:crypto";
import { ORIGINE_DETAIL_GENERATION } from "../approbation-forcee";
import { factCheckClaudePasse } from "./fact-check-claude-drapeau";

export const CLE_DEROGATION_RESERVES = "derogationReserves";
export const CODE_BARRIERE_FAITS = "fact-check-claude";
export const MOTIF_MIN_CARACTERES = 30;
export const MOTIF_MAX_CARACTERES = 1000;
const MAX_PHRASES = 20;
const MAX_PHRASE = 300;

export interface DerogationReserves {
  /** Identifiant de la personne (`ReviewQueue.reviewedBy`). */
  readonly par: string;
  readonly parEmail: string;
  readonly motif: string;
  /** Horodatage ISO. */
  readonly le: string;
  readonly nonVerifiees: number;
  readonly phrases: ReadonlyArray<string>;
  /** Empreinte du texte jugé : un texte modifié depuis annule la dérogation. */
  readonly empreinte: string;
  /** Empreinte des réserves vues par la personne : une nouvelle vérification l'annule. */
  readonly empreinteReserves: string;
}

export type ReservesFaits =
  | {
      readonly etat: "avec_reserve";
      readonly nonVerifiees: number;
      readonly phrases: string[];
      readonly empreinteReserves: string;
    }
  | { readonly etat: "contredite" }
  | { readonly etat: "pas_de_reserve" };

const obj = (v: unknown): Record<string, unknown> | null =>
  typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

/**
 * « Avec réserve » = la barrière `fact-check-claude` existe, annonce 0 contredite (entier) et au
 * moins une non vérifiée, sans erreur ni constat « refutee ». Tout le reste est refusé : preuve déjà
 * réussie, vérification absente ou en erreur, forme inconnue (vérification en deux phases).
 */
export function analyserReserves(sortie: unknown): ReservesFaits {
  const s = obj(sortie);
  if (!s || factCheckClaudePasse(s)) return { etat: "pas_de_reserve" };
  const barrieres = Array.isArray(s.barrieresRelecture) ? s.barrieresRelecture : [];
  const b = barrieres.map(obj).find((x) => x?.code === CODE_BARRIERE_FAITS);
  const d = obj(b?.detail);
  if (!d || d.erreur === true) return { etat: "pas_de_reserve" };
  // Vérification en cours (début sans fin) : le verdict enregistré est celui d'avant.
  const v = obj(s.verificationDepot);
  if (v && v.finLe === undefined) return { etat: "pas_de_reserve" };
  const constats = Array.isArray(d.constats) ? d.constats.map(obj) : [];
  if (constats.some((c) => c?.statut === "refutee")) return { etat: "contredite" };
  const { contredites, non_verifiees: non } = d;
  if (typeof contredites !== "number" || !Number.isInteger(contredites) || contredites < 0) {
    return { etat: "pas_de_reserve" };
  }
  if (contredites > 0) return { etat: "contredite" };
  // AUD-L7b : la génération n'enregistrait pas `detail`, donc n'ouvrait aucune dérogation. Elle
  // l'enregistre désormais pour voir les faits contredits, sans rien rendre approuvable de plus.
  if (b?.origine === ORIGINE_DETAIL_GENERATION) return { etat: "pas_de_reserve" };
  if (typeof non !== "number" || !Number.isInteger(non) || non < 1) {
    return { etat: "pas_de_reserve" };
  }
  const phrases = constats
    .filter((c) => c?.statut === "non-verifiee" && typeof c.affirmation === "string")
    .slice(0, MAX_PHRASES)
    .map((c) => (c!.affirmation as string).slice(0, MAX_PHRASE));
  const empreinteReserves = createHash("sha256")
    .update(JSON.stringify([non, phrases]))
    .digest("hex");
  return { etat: "avec_reserve", nonVerifiees: non, phrases, empreinteReserves };
}

/** Empreinte du texte vérifié (mêmes champs que `texteAVerifier` du dépôt). */
export function empreinteTexte(sortie: unknown): string {
  const s = obj(sortie) ?? {};
  const faq = Array.isArray(s.faq) ? s.faq.map(obj) : [];
  const texte = [s.title, s.directAnswer, s.bodyHtml, ...faq.map((f) => f?.answer)]
    .map((x) => (typeof x === "string" ? x : ""))
    .join("\u0001");
  return createHash("sha256").update(texte).digest("hex");
}

export type ResultatDemande =
  | { readonly ok: true; readonly derogation: DerogationReserves; readonly sortie: unknown }
  | {
      readonly ok: false;
      readonly code: "role" | "motif" | "contredite" | "pas_de_reserve" | "reserves_changees";
      readonly raison: string;
    };

/** Contrôles de la demande ; rend la sortie enrichie du marqueur. N'écrit rien. */
export function demanderDerogation(a: {
  readonly sortie: unknown;
  readonly role: string;
  readonly userId: string;
  readonly email: string;
  readonly motif: string;
  readonly maintenant: Date;
  /** Empreinte des réserves affichées à la personne ; si elle a changé depuis, refus. */
  readonly empreinteReservesVue?: string;
}): ResultatDemande {
  if (a.role !== "super_admin") {
    return { ok: false, code: "role", raison: "Réservé au rôle super_admin." };
  }
  const motif = (a.motif ?? "").trim();
  if (motif.length < MOTIF_MIN_CARACTERES || motif.length > MOTIF_MAX_CARACTERES) {
    return {
      ok: false,
      code: "motif",
      raison: `Le motif est obligatoire : entre ${MOTIF_MIN_CARACTERES} et ${MOTIF_MAX_CARACTERES} caractères.`,
    };
  }
  if (!a.userId.trim()) return { ok: false, code: "role", raison: "Personne non identifiée." };
  const r = analyserReserves(a.sortie);
  if (r.etat === "contredite") {
    return {
      ok: false,
      code: "contredite",
      raison: "Une affirmation est contredite : la publication malgré les réserves est interdite.",
    };
  }
  if (r.etat !== "avec_reserve") {
    return {
      ok: false,
      code: "pas_de_reserve",
      raison:
        "La vérification des faits n'a pas rendu « avec réserve » (absente, en erreur, déjà réussie ou de forme inconnue) : rien à déroger.",
    };
  }
  if (a.empreinteReservesVue !== undefined && a.empreinteReservesVue !== r.empreinteReserves) {
    return {
      ok: false,
      code: "reserves_changees",
      raison:
        "Les réserves ont changé depuis l'affichage (nouvelle vérification) : relisez-les, puis recommencez.",
    };
  }
  const derogation: DerogationReserves = {
    par: a.userId,
    parEmail: a.email,
    motif,
    le: a.maintenant.toISOString(),
    nonVerifiees: r.nonVerifiees,
    phrases: r.phrases,
    empreinte: empreinteTexte(a.sortie),
    empreinteReserves: r.empreinteReserves,
  };
  return {
    ok: true,
    derogation,
    sortie: { ...(obj(a.sortie) ?? {}), [CLE_DEROGATION_RESERVES]: derogation },
  };
}

/**
 * Relu par le point final : le marqueur n'est accepté que s'il est complet, posé par la personne qui
 * approuve, sur le texte actuel, et si la barrière enregistrée dit toujours « avec réserve ».
 */
export function derogationReservesValide(
  sortie: unknown,
  validePar: string | null | undefined,
): DerogationReserves | null {
  const s = obj(sortie);
  const m = obj(s?.[CLE_DEROGATION_RESERVES]);
  if (!s || !m || typeof validePar !== "string" || validePar.trim() === "") return null;
  if (typeof m.par !== "string" || m.par !== validePar.trim()) return null;
  if (typeof m.motif !== "string" || m.motif.trim().length < MOTIF_MIN_CARACTERES) return null;
  if (typeof m.le !== "string" || Number.isNaN(Date.parse(m.le))) return null;
  if (m.empreinte !== empreinteTexte(s)) return null;
  const r = analyserReserves(s);
  if (r.etat !== "avec_reserve") return null;
  if (m.empreinteReserves !== r.empreinteReserves) return null;
  return {
    par: m.par,
    parEmail: typeof m.parEmail === "string" ? m.parEmail : "",
    motif: m.motif.trim(),
    le: m.le,
    nonVerifiees: r.nonVerifiees,
    phrases: r.phrases,
    empreinte: m.empreinte as string,
    empreinteReserves: r.empreinteReserves,
  };
}

/** Ligne lisible pour la fiche (`reviewNotes`) et le verdict. */
export function resumeDerogation(d: DerogationReserves): string {
  return (
    `Publié malgré les réserves de la vérification des faits (${d.nonVerifiees} affirmation(s) non vérifiée(s)) ` +
    `par ${d.parEmail || d.par}, le ${d.le}. Motif : ${d.motif}`
  );
}

/**
 * Copie de la sortie SANS le marqueur de dérogation (annulation d'une approbation « malgré les
 * réserves » dont l'envoi a échoué). Rend `null` si le marqueur n'est pas celui posé par `par` à `le`
 * (une autre dérogation, ou aucune : rien à retirer).
 */
export function retirerDerogation(
  sortie: unknown,
  marque: { readonly par: string; readonly le: string },
): Record<string, unknown> | null {
  const s = obj(sortie);
  const m = obj(s?.[CLE_DEROGATION_RESERVES]);
  if (!s || !m || m.par !== marque.par || m.le !== marque.le) return null;
  const { [CLE_DEROGATION_RESERVES]: _retire, ...reste } = s;
  void _retire;
  return reste;
}
