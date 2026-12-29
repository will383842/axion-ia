/** Les mots et les dates communs aux écrans des challenges au nouveau dessin. */
import type { StatutChallenge } from "@/features/apporteurs-reseau/challenge-regles";

const MOIS = [
  "janv.",
  "févr.",
  "mars",
  "avr.",
  "mai",
  "juin",
  "juil.",
  "août",
  "sept.",
  "oct.",
  "nov.",
  "déc.",
] as const;

/** « AAAA-MM-JJ » en « 1er déc. ». L'année est dite à part quand elle compte. */
export function jourCourt(iso: string): string {
  const [, m, j] = iso.split("-").map(Number);
  return `${j === 1 ? "1er" : j} ${MOIS[(m ?? 1) - 1] ?? ""}`;
}

export function periodeCourte(debutLe: string, finLe: string): string {
  return `${jourCourt(debutLe)} au ${jourCourt(finLe)} ${finLe.slice(0, 4)}`;
}

export type Moment = "brouillon" | "suspendu" | "archive" | "a_venir" | "en_cours" | "termine";

export function momentDe(
  c: { statut: StatutChallenge; debutLe: string; finLe: string; suspendu?: unknown },
  aujourdhui: string,
): Moment {
  if (c.statut === "brouillon") return "brouillon";
  if (c.statut === "archive") return "archive";
  if (c.suspendu) return "suspendu";
  if (aujourdhui < c.debutLe) return "a_venir";
  return aujourdhui > c.finLe ? "termine" : "en_cours";
}

export const MOTS_MOMENT: Record<
  Moment,
  { mot: string; ton: "neutral" | "success" | "warning" | "destructive" }
> = {
  brouillon: { mot: "Brouillon", ton: "neutral" },
  suspendu: { mot: "Suspendu", ton: "warning" },
  archive: { mot: "Archivé", ton: "neutral" },
  a_venir: { mot: "À venir", ton: "warning" },
  en_cours: { mot: "En cours", ton: "success" },
  termine: { mot: "Terminé", ton: "neutral" },
};
