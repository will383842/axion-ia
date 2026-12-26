/**
 * Lecture défensive de `outputJsonRaw.verificationWeb` (vérification web élargie). Champ
 * facultatif : absent quand le réglage est éteint. Lecture seule, aucune action.
 */

export type VerdictLu = "verifiee" | "refutee" | "non-verifiee";

export interface FaitLu {
  readonly affirmation: string;
  readonly statut: VerdictLu;
  readonly note: string;
  /** Liens `http:` ou `https:` seulement. */
  readonly sources: ReadonlyArray<string>;
}

export interface NoteVerificationWebLue {
  readonly etat: "Complète" | "Partielle" | "Non faite";
  readonly raison?: string;
  readonly confirmes: number;
  readonly contredits: number;
  readonly sansPreuve: number;
  /** Les faits contredits d'abord. */
  readonly faits: ReadonlyArray<FaitLu>;
  readonly texteReecrit: boolean;
  /** Faits vérifiés sur une version précédente du texte : hors compteurs. */
  readonly faitsAnterieurs: ReadonlyArray<FaitLu>;
}

const estObjet = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const texte = (v: unknown): string => (typeof v === "string" ? v : "");

const ETATS = { complete: "Complète", partielle: "Partielle", impossible: "Non faite" } as const;
const ORDRE: Record<VerdictLu, number> = { refutee: 0, "non-verifiee": 1, verifiee: 2 };

function estLienWeb(v: unknown): v is string {
  if (typeof v !== "string") return false;
  try {
    const { protocol } = new URL(v);
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
}

const LIBELLES: Record<VerdictLu, string> = {
  refutee: "Contredit",
  "non-verifiee": "Sans preuve",
  verifiee: "Confirmé",
};

/** Libellé affiché ; un fait contredit sans aucune source le dit. */
export function libelleVerdict(f: Pick<FaitLu, "statut" | "sources">): string {
  return f.statut === "refutee" && f.sources.length === 0
    ? "Contredit sans source"
    : LIBELLES[f.statut];
}

function lireFaits(verdicts: ReadonlyArray<unknown>): FaitLu[] {
  const faits: FaitLu[] = [];
  for (const v of verdicts) {
    if (!estObjet(v)) continue;
    const s = v["statut"];
    if (s !== "verifiee" && s !== "refutee" && s !== "non-verifiee") continue;
    faits.push({
      affirmation: texte(v["affirmation"]),
      statut: s,
      note: texte(v["note"]),
      // Sans doublon : une adresse citée deux fois ne s'affiche qu'une fois.
      sources: Array.isArray(v["sources"]) ? [...new Set(v["sources"].filter(estLienWeb))] : [],
    });
  }
  return faits.sort((a, b) => ORDRE[a.statut] - ORDRE[b.statut]);
}

export function lireNoteVerificationWeb(outputJsonRaw: unknown): NoteVerificationWebLue | null {
  if (!estObjet(outputJsonRaw)) return null;
  const note = outputJsonRaw["verificationWeb"];
  if (!estObjet(note)) {
    // Payée puis abandonnée sans aucun verdict : seule la raison est connue.
    const abandon = texte(outputJsonRaw["verificationWebAbandonnee"]);
    return abandon
      ? {
          etat: "Non faite",
          raison: abandon,
          confirmes: 0,
          contredits: 0,
          sansPreuve: 0,
          faits: [],
          texteReecrit: false,
          faitsAnterieurs: [],
        }
      : null;
  }
  const statut = note["statut"];
  if (statut !== "complete" && statut !== "partielle" && statut !== "impossible") return null;
  if (!Array.isArray(note["verdicts"])) return null;
  const faits = lireFaits(note["verdicts"]);
  const anterieurs = note["verdictsAnterieurs"];
  const compte = (s: VerdictLu): number => faits.filter((f) => f.statut === s).length;
  const raison = texte(note["raison"]);
  return {
    etat: ETATS[statut],
    ...(raison ? { raison } : {}),
    confirmes: compte("verifiee"),
    contredits: compte("refutee"),
    sansPreuve: compte("non-verifiee"),
    faits,
    texteReecrit: note["texteReecrit"] === true,
    faitsAnterieurs: Array.isArray(anterieurs) ? lireFaits(anterieurs) : [],
  };
}
