/**
 * « Publier quand même » pour une fiche retenue par la porte qualité UNIQUEMENT pour la FORME.
 *
 * Même modèle que `fact-check/derogation-reserves.ts` : un MARQUEUR (`derogationForme`) dans la sortie
 * du job (JSON existant, aucune migration) dit qui, quand, pourquoi (motif de 30 à 1 000 caractères) et
 * sur quel texte (empreinte). Le point final (`point-final.ts`) le relit, REJOUE l'analyse sur le texte
 * actuel et ne l'honore que si la retenue est encore de forme seule. Texte modifié = dérogation annulée.
 *
 * Liste FERMÉE des critères dérogeables (`CRITERES_FORME_DEROGEABLES`, constante unique) :
 *  - B07 (apport original) ;
 *  - B11 (complétude) SEULEMENT si toutes ses causes sont de forme (longueur, nombre de H2, point clé,
 *    titres, méta-description, réponse directe, Markdown) : une cause de FOND (sources externes
 *    manquantes, titre qui enfreint la doctrine) reste bloquante ;
 *  - B11c (réponse sous le H1).
 * Tout le reste bloque, même pour une personne : faits, prix, doctrine, doublons, intention, auteur,
 * texte caché, B08, B11a, B11b, critère non évalué, note sous le seuil de blocage.
 *
 * Module PUR : aucune base, aucune horloge implicite. Ne lève jamais.
 */

import { createHash } from "node:crypto";
import { peutEcrire } from "@/server/auth/habilitations";
import { empreinteTexte } from "../fact-check/derogation-reserves";
import { factCheckClaudePasse } from "../fact-check/fact-check-claude-drapeau";
import { causesB11 } from "./criteres/completude";
import { LIBELLES_CRITERES } from "./libelles";
import type { ContenuPorte, ContextePorte, VerdictPorte } from "./types";

export const CLE_DEROGATION_FORME = "derogationForme";
/** Liste fermée, constante unique. */
export const CRITERES_FORME_DEROGEABLES: ReadonlyArray<string> = Object.freeze([
  "B07",
  "B11",
  "B11c",
]);
export const MOTIF_FORME_MIN = 30;
export const MOTIF_FORME_MAX = 1000;
const MAX_RAISONS = 10;
const MAX_RAISON = 300;

export interface DerogationForme {
  readonly par: string;
  readonly parEmail: string;
  readonly motif: string;
  readonly le: string;
  readonly criteres: ReadonlyArray<string>;
  readonly raisons: ReadonlyArray<string>;
  /** Empreinte du texte jugé : un texte modifié depuis annule la dérogation. */
  readonly empreinte: string;
}

export interface Bloquant {
  readonly id: string;
  readonly raison: string;
}

export type AnalyseForme =
  | {
      readonly seule: true;
      readonly criteres: ReadonlyArray<string>;
      readonly raisons: ReadonlyArray<string>;
    }
  | { readonly seule: false; readonly bloquants: ReadonlyArray<Bloquant> };

const obj = (v: unknown): Record<string, unknown> | null =>
  typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

/**
 * La retenue vient-elle de la FORME seule ? Oui si au moins un motif existe, si tous sont des « echec »
 * de la liste fermée, si B11 n'a aucune cause de fond, et si la note reste au-dessus du seuil de blocage.
 */
export function analyserFormeSeule(
  verdict: VerdictPorte,
  contenu: ContenuPorte,
  contexte: ContextePorte,
): AnalyseForme {
  const bloquants: Bloquant[] = [];
  const criteres: string[] = [];
  const raisons: string[] = [];
  for (const m of verdict.motifs) {
    if (m.statut !== "echec" || !CRITERES_FORME_DEROGEABLES.includes(m.id)) {
      bloquants.push({ id: m.id, raison: m.raison });
      continue;
    }
    if (m.id === "B11") {
      let causes: ReturnType<typeof causesB11> = [];
      try {
        causes = causesB11(contenu, contexte, contexte.reglages);
      } catch {
        // échec fermé : B11 non analysable = bloquant
      }
      const fond = causes.filter((c) => c.nature === "fond");
      if (causes.length === 0 || fond.length > 0) {
        bloquants.push({
          id: "B11",
          raison: fond.length > 0 ? fond.map((c) => c.raison).join(" ") : m.raison,
        });
        continue;
      }
      raisons.push(...causes.map((c) => c.raison));
    } else {
      raisons.push(m.raison);
    }
    criteres.push(m.id);
  }
  const seuil = (verdict.seuilsFiges as { seuilBloque?: unknown }).seuilBloque;
  if (typeof seuil !== "number" || !Number.isFinite(seuil) || !Number.isFinite(verdict.note)) {
    bloquants.push({ id: "NOTE", raison: "Seuil de blocage ou note illisible." });
  } else if (verdict.note < seuil) {
    bloquants.push({
      id: "NOTE",
      raison: `Note ${verdict.note} sous le seuil de blocage ${seuil}.`,
    });
  }
  if (verdict.motifs.length === 0 || bloquants.length > 0) {
    return { seule: false, bloquants };
  }
  return { seule: true, criteres, raisons };
}

/** Phrase pour un refus : ce qui bloque, nommé (« B03 (prix et faits canoniques) : … »). */
export function messageBloquants(bloquants: ReadonlyArray<Bloquant>): string {
  const liste = bloquants
    .map((b) => {
      const l = LIBELLES_CRITERES[b.id];
      return `${b.id}${l ? ` (${l})` : ""} : ${b.raison}`;
    })
    .join(" ; ");
  return (
    "« Publier quand même » est réservé aux retenues de forme seule. Ce qui bloque : " +
    (liste || "aucun défaut de forme à déroger") +
    ". Corrigez le texte (« Demander des modifications »)."
  ).slice(0, 900);
}

/** Empreinte du texte jugé : texte vérifié (titre, réponse, corps, FAQ) + méta-description et titre de page. */
export function empreinteForme(sortie: unknown): string {
  const s = obj(sortie) ?? {};
  const meta = [s.metaDescription, s.metaTitle]
    .map((x) => (typeof x === "string" ? x : ""))
    .join("\u0001");
  return createHash("sha256")
    .update(`${empreinteTexte(sortie)}\u0002${meta}`)
    .digest("hex");
}

export type ResultatDemandeForme =
  | { readonly ok: true; readonly derogation: DerogationForme; readonly sortie: unknown }
  | {
      readonly ok: false;
      readonly code: "role" | "motif" | "pas_forme" | "faits";
      readonly raison: string;
    };

/** Contrôles de la demande ; rend la sortie enrichie du marqueur. N'écrit rien. */
export function demanderDerogationForme(a: {
  readonly sortie: unknown;
  readonly role: string;
  readonly userId: string;
  readonly email: string;
  readonly motif: string;
  readonly maintenant: Date;
  readonly analyse: AnalyseForme;
}): ResultatDemandeForme {
  if (!peutEcrire(a.role) || !a.userId.trim()) {
    return { ok: false, code: "role", raison: "Votre rôle permet de lire, pas de décider." };
  }
  const motif = (a.motif ?? "").trim();
  if (motif.length < MOTIF_FORME_MIN || motif.length > MOTIF_FORME_MAX) {
    return {
      ok: false,
      code: "motif",
      raison: `Le motif est obligatoire : entre ${MOTIF_FORME_MIN} et ${MOTIF_FORME_MAX} caractères.`,
    };
  }
  if (!a.analyse.seule) {
    return { ok: false, code: "pas_forme", raison: messageBloquants(a.analyse.bloquants) };
  }
  if (!factCheckClaudePasse(a.sortie)) {
    return {
      ok: false,
      code: "faits",
      raison:
        "La vérification des faits n'a pas abouti pour ce texte : « Publier quand même » ne s'applique pas.",
    };
  }
  const derogation: DerogationForme = {
    par: a.userId,
    parEmail: a.email,
    motif,
    le: a.maintenant.toISOString(),
    criteres: [...a.analyse.criteres],
    raisons: a.analyse.raisons.slice(0, MAX_RAISONS).map((r) => r.slice(0, MAX_RAISON)),
    empreinte: empreinteForme(a.sortie),
  };
  return {
    ok: true,
    derogation,
    sortie: { ...(obj(a.sortie) ?? {}), [CLE_DEROGATION_FORME]: derogation },
  };
}

/** Relu par le point final : complet, posé par la personne qui approuve, sur le texte actuel. */
export function derogationFormeValide(
  sortie: unknown,
  validePar: string | null | undefined,
): DerogationForme | null {
  const s = obj(sortie);
  const m = obj(s?.[CLE_DEROGATION_FORME]);
  if (!s || !m || typeof validePar !== "string" || validePar.trim() === "") return null;
  if (typeof m.par !== "string" || m.par !== validePar.trim()) return null;
  if (typeof m.motif !== "string" || m.motif.trim().length < MOTIF_FORME_MIN) return null;
  if (typeof m.le !== "string" || Number.isNaN(Date.parse(m.le))) return null;
  if (m.empreinte !== empreinteForme(s)) return null;
  const criteres = Array.isArray(m.criteres)
    ? m.criteres.filter((c): c is string => typeof c === "string")
    : [];
  if (criteres.length === 0 || criteres.some((c) => !CRITERES_FORME_DEROGEABLES.includes(c))) {
    return null;
  }
  return {
    par: m.par,
    parEmail: typeof m.parEmail === "string" ? m.parEmail : "",
    motif: m.motif.trim(),
    le: m.le,
    criteres,
    raisons: Array.isArray(m.raisons)
      ? m.raisons.filter((r): r is string => typeof r === "string").slice(0, MAX_RAISONS)
      : [],
    empreinte: m.empreinte as string,
  };
}

/** Ligne lisible pour la fiche (`reviewNotes`) et le verdict. */
export function resumeDerogationForme(d: DerogationForme): string {
  return (
    `Publié quand même malgré une retenue de forme (${d.criteres.join(", ")}) ` +
    `par ${d.parEmail || d.par}, le ${d.le}. Motif : ${d.motif}`
  );
}

/** Copie de la sortie SANS le marqueur (annulation d'une approbation dont l'envoi a échoué). */
export function retirerDerogationForme(
  sortie: unknown,
  marque: { readonly par: string; readonly le: string },
): Record<string, unknown> | null {
  const s = obj(sortie);
  const m = obj(s?.[CLE_DEROGATION_FORME]);
  if (!s || !m || m.par !== marque.par || m.le !== marque.le) return null;
  const { [CLE_DEROGATION_FORME]: _retire, ...reste } = s;
  void _retire;
  return reste;
}
