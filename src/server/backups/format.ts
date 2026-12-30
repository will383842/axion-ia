/**
 * Backups & DR (ADR 0032) — helpers de formatage (server-only, FR).
 */

import { CADENCES, type EtatTache } from "./taches";

export function formatBytes(bytes: bigint | number | null): string {
  if (bytes == null) return "—";
  const n = typeof bytes === "bigint" ? Number(bytes) : bytes;
  if (!Number.isFinite(n) || n <= 0) return "—";
  const units = ["o", "Ko", "Mo", "Go", "To"];
  let v = n;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i += 1;
  }
  return `${v.toFixed(v >= 10 || i === 0 ? 0 : 1)} ${units[i]}`;
}

export function formatDuration(sec: number | null): string {
  if (sec == null || sec < 0) return "—";
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (m < 60) return s ? `${m}min ${s}s` : `${m}min`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}min`;
}

export function formatDateFr(d: Date | null): string {
  if (!d) return "—";
  return d.toLocaleString("fr-FR", { timeZone: "Europe/Paris" });
}

function dureeCourte(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  return h < 48 ? `${h} h` : `${Math.floor(h / 24)} j`;
}

/** Une ligne par tâche : « Quotidienne : à l'heure », « … : à l'arrêt, 5 h de retard ». */
export function libelleTache(t: EtatTache): string {
  const { nom, attendu } = CADENCES[t.cadence];
  switch (t.situation) {
    case "a_l_heure":
      return `${nom} : à l'heure`;
    case "en_echec":
      return `${nom} : dernier passage en échec`;
    case "arretee":
      return `${nom} : à l'arrêt, ${dureeCourte(t.retardMin)} de retard (${attendu} attendu)`;
    case "suspendue":
      return `${nom} : suspendue exprès`;
    case "jamais_vue":
      return `${nom} : aucun compte rendu reçu`;
  }
}

/** Les seules tâches d'un composant dans cette situation, en une phrase. */
export function resumeTaches(
  taches: readonly EtatTache[],
  situation: "arretee" | "en_echec",
): string {
  return taches
    .filter((t) => t.situation === situation)
    .map(libelleTache)
    .join(" ; ");
}
