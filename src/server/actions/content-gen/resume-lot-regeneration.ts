/**
 * F131 — texte affiché après « Régénérer le lot tier-1 » : combien sont partis, combien ont été
 * refusés, et pourquoi. Avant, les refus du lot étaient jetés et l'écran ne disait rien.
 *
 * Module pur (types seulement importés) : testable sans base ni file d'attente.
 */
import type { RegenerateBatchResult } from "./regenerate";
import type { ResultatAction } from "./_roles";

/** Libellés lisibles des motifs connus ; un motif inconnu s'affiche tel quel. */
const LIBELLES_MOTIFS: Readonly<Record<string, string>> = {
  refresh_in_flight: "une régénération est déjà en cours pour cet article",
  file_indisponible: "file d'attente indisponible",
  envoi_file_echoue: "envoi en file échoué",
};

function pluriel(n: number, un: string, plusieurs: string): string {
  return `${n} ${n > 1 ? plusieurs : un}`;
}

export function resumerLotRegeneration(lot: RegenerateBatchResult): ResultatAction {
  if (lot.results.length === 0) {
    return { ok: true, message: "Aucun article tier-1 à régénérer." };
  }
  const lances = lot.results.filter((r) => r.ok && r.jobId && !r.skippedReason).length;
  const refuses = lot.results.filter((r) => !(r.ok && r.jobId && !r.skippedReason));
  const motifs = [
    ...new Set(
      refuses.map((r) => {
        const brut = r.message?.trim() || r.skippedReason?.trim() || "motif non précisé";
        return LIBELLES_MOTIFS[brut] ?? brut;
      }),
    ),
  ];
  const entete = `${pluriel(lances, "régénération lancée", "régénérations lancées")}, ${pluriel(
    refuses.length,
    "refusée",
    "refusées",
  )}.`;
  if (refuses.length === 0) return { ok: true, message: entete };
  const message = `${entete} Motif${motifs.length > 1 ? "s" : ""} : ${motifs.join(" ; ")}.`;
  // Rien n'est parti : c'est un refus, pas un succès.
  return lances === 0 ? { ok: false, message } : { ok: true, message };
}
