/**
 * DÉCISION UNIQUE « bloquant ou non » de la porte qualité (C50, ordre de Will du 22/12/2026).
 *
 * Règle du 21/12 : un défaut de FORME ne bloque JAMAIS ; il est noté (`notesForme`) et le contenu passe.
 * Seul le FOND grave bloque (sources, doctrine, interdits, preuve des faits, plancher de mots, titre
 * absent ou rejeté, critère non évalué, note sous le seuil), avec son motif (`motifsFond`).
 *
 * Tous les chemins (approbation depuis la liste, la fiche, la console, en masse ; publication
 * automatique du worker ; mise à jour d'un article ; porte du générateur ; campagne) lisent le verdict
 * de la porte PAR CETTE FONCTION. Aucun ne rappelle la porte avec ses propres options de tolérance.
 * Un test d'inventaire (`decision-unique-inventaire.spec.ts`) refuse tout appel direct hors liste blanche.
 *
 * Module PUR : aucune E/S, aucune horloge, ne lève jamais (échec fermé : en cas de doute, le fond bloque).
 */

import { PREFIXE_CAUSE_LEGERE, causesB11 } from "./criteres/completude";
import { evaluerNotesGeo } from "./criteres/geo";
import { CRITERES_FORME_NON_BLOQUANTS, CRITERES_SOURCE_INDISPONIBLE_NOTEE } from "./criteres-forme";
import type { ContenuPorte, ContextePorte, VerdictPorte } from "./types";

export { CRITERES_FORME_NON_BLOQUANTS };

export interface DecisionUnique {
  /** Vrai si au moins un motif de FOND bloque. */
  readonly bloque: boolean;
  /** Motifs de fond, lisibles (« B03 : … »). Vide si rien ne bloque. */
  readonly motifsFond: ReadonlyArray<string>;
  /** Identifiants des critères de fond en cause (« B03 », « NOTE »…), sans doublon. */
  readonly criteresFond: ReadonlyArray<string>;
  /** Défauts de forme, notés (« À améliorer (non bloquant) : … »). Ne bloquent jamais. */
  readonly notesForme: ReadonlyArray<string>;
}

/** Début de la raison d'un critère dont le contrôle a levé une erreur : échec fermé, jamais de la forme. */
const PREFIXE_ERREUR_CRITERE = "Le contrôle a échoué";

const libelle = (id: string, raison: string): string => `${id} : ${raison}`;
const idDe = (motif: string): string => motif.split(" : ")[0] ?? motif;

/**
 * Décide à partir du verdict de la porte. `contenu` et `contexte` servent à découper B11 en causes ;
 * absents, un échec B11 est du fond (échec fermé).
 */
export function decider(
  verdict: VerdictPorte,
  contenu?: ContenuPorte,
  contexte?: ContextePorte,
): DecisionUnique {
  const fond: string[] = [];
  const ids: string[] = [];
  const notes: string[] = [];
  const noter = (raison: string) => {
    const t = raison.startsWith(PREFIXE_CAUSE_LEGERE) ? raison : `${PREFIXE_CAUSE_LEGERE}${raison}`;
    if (!notes.includes(t)) notes.push(t);
  };

  // Échec fermé : un critère non « ok » sans motif correspondant (verdict incohérent) compte comme un motif.
  const idsMotifs = new Set(verdict.motifs.map((m) => m.id));
  const orphelins = verdict.criteres
    .filter((c) => c.statut !== "ok" && !idsMotifs.has(c.id))
    .map((c) => ({
      id: c.id,
      classe: c.classe,
      statut: c.statut as "echec" | "non_evalue",
      raison: c.raison ?? "",
    }));
  for (const motif of [...verdict.motifs, ...orphelins]) {
    const m = { ...motif, raison: typeof motif.raison === "string" ? motif.raison : "" };
    if (m.statut === "echec" && m.id === "B11") {
      let causes: ReturnType<typeof causesB11> = [];
      if (contenu && contexte) {
        try {
          causes = causesB11(contenu, contexte, contexte.reglages);
        } catch {
          causes = [];
        }
      }
      if (causes.length === 0) {
        fond.push(libelle("B11", m.raison));
        continue;
      }
      const dures = causes.filter((k) => !k.legere);
      for (const k of causes) {
        if (k.legere) noter(k.raison);
      }
      if (dures.length === 0) {
        // B11 en échec sans cause dure : incohérence, échec fermé.
        fond.push(libelle("B11", m.raison));
      } else {
        for (const k of dures) fond.push(libelle("B11", k.raison));
      }
      continue;
    }
    // Forme : en échec, ou non évaluée parce qu'une source manque (jamais une erreur du contrôle lui-même).
    const noteSeulement =
      CRITERES_FORME_NON_BLOQUANTS.has(m.id) ||
      (m.statut === "non_evalue" && CRITERES_SOURCE_INDISPONIBLE_NOTEE.has(m.id));
    if (noteSeulement && !m.raison.startsWith(PREFIXE_ERREUR_CRITERE)) {
      noter(libelle(m.id, m.statut === "non_evalue" ? `non évalué, ${m.raison}` : m.raison));
      continue;
    }
    // Tout le reste est du FOND : critère de fond en échec, critère non évalué, réglages illisibles.
    fond.push(libelle(m.id, m.raison));
  }

  // Causes légères de B11 quand B11 passe : déjà notées dans ses preuves par la porte.
  for (const c of verdict.criteres) {
    if (c.id !== "B11" || c.statut !== "ok") continue;
    for (const p of c.preuves ?? []) {
      if (typeof p === "string" && p.startsWith(PREFIXE_CAUSE_LEGERE)) noter(p);
    }
  }

  // Notes GEO (G1 à G8) : signal seulement, ajoutées aux notes de forme, jamais au fond (C67).
  if (contenu) {
    try {
      for (const g of evaluerNotesGeo(contenu, contexte)) noter(libelle(g.id, g.raison));
    } catch {
      // un signal ne gêne jamais la décision
    }
  }

  const reglages = (verdict.seuilsFiges ?? {}) as {
    seuilBloque?: unknown;
    seuilPublication?: unknown;
  };
  const seuilBloque = reglages.seuilBloque;
  const seuilPublication = reglages.seuilPublication;
  if (
    typeof seuilBloque !== "number" ||
    !Number.isFinite(seuilBloque) ||
    !Number.isFinite(verdict.note)
  ) {
    fond.push("NOTE : seuil de blocage ou note illisible.");
  } else if (verdict.note < seuilBloque) {
    fond.push(`NOTE : note ${verdict.note} sous le seuil de blocage ${seuilBloque}.`);
  } else if (
    verdict.verdict !== "publiable" &&
    verdict.motifs.length === 0 &&
    typeof seuilPublication === "number" &&
    verdict.note < seuilPublication
  ) {
    fond.push(`NOTE : note ${verdict.note} sous le seuil de publication ${seuilPublication}.`);
  } else if (verdict.verdict !== "publiable" && verdict.motifs.length === 0) {
    // Verdict non publiable sans aucun motif ni note en cause : cause inconnue, échec fermé.
    fond.push("PORTE : verdict non publiable sans motif lisible.");
  }

  for (const f of fond) {
    const id = idDe(f);
    if (!ids.includes(id)) ids.push(id);
  }
  return { bloque: fond.length > 0, motifsFond: fond, criteresFond: ids, notesForme: notes };
}

/** « À améliorer (non bloquant) : a ; b » : ligne pour `reviewNotes`, ou `null` s'il n'y a rien à noter. */
export function ligneNotesForme(notesForme: ReadonlyArray<string>): string | null {
  if (notesForme.length === 0) return null;
  const corps = notesForme.map((n) =>
    n.startsWith(PREFIXE_CAUSE_LEGERE) ? n.slice(PREFIXE_CAUSE_LEGERE.length) : n,
  );
  return `À améliorer (non bloquant) : ${corps.join(" ; ")}`.slice(0, 1500);
}

/** Phrase de refus : le fond qui bloque, nommé. */
export function messageRefusFond(motifsFond: ReadonlyArray<string>): string {
  return `Retenue par la porte qualité (fond) : ${motifsFond.join(" ; ")}`.slice(0, 900);
}
