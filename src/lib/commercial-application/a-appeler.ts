// « À appeler » : un candidat apporteur dont le contrat est parti depuis 10 jours sans signature
// (plan PLAN-A-APPELER, décisions de Will, 2026-12-08).
//
// Module PUR, sans import serveur : lu par la liste (serveur) et par le passage quotidien (worker).
// Aucun état stocké : l'échéance se CALCULE à partir de l'étape et des appels déjà notés
// (table `apporteur_appels`). Jours comptés à Paris, comparés comme chaînes « AAAA-MM-JJ ».

import type { EtapeSuivi } from "./etape-suivi-apporteur";

/** Jours entre l'envoi du contrat (ou le dernier rappel) et l'appel. */
export const JOURS_AVANT_APPEL = 10;

export const DECISIONS_APPEL = ["va_signer", "rappeler", "clore"] as const;
export type DecisionAppel = (typeof DECISIONS_APPEL)[number];

export interface ResumeAppels {
  readonly nombre: number;
  readonly dernier: {
    readonly id: string;
    readonly appeleAt: Date;
    readonly decision: DecisionAppel;
    /** « AAAA-MM-JJ », nul seulement pour « clore ». */
    readonly revoirLe: string | null;
  } | null;
}

export const AUCUN_APPEL: ResumeAppels = { nombre: 0, dernier: null };

export type MotifEcheance = "premier" | "rappel" | "verification" | "rouvert";

const FORMAT_JOUR = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Paris",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** « AAAA-MM-JJ », heure de Paris. */
export function jourParis(d: Date): string {
  return FORMAT_JOUR.format(d);
}

/** Le jour de Paris situé `jours` jours après `d`. */
export function jourParisPlus(d: Date, jours: number): string {
  return jourParis(new Date(d.getTime() + jours * 86_400_000));
}

/**
 * Quand appeler, et pourquoi ; `null` si ce n'est pas une affaire d'appel (étape autre que
 * « Contrat envoyé » : signé, classé, pas encore envoyé…).
 */
export function echeanceAppel(
  etape: EtapeSuivi,
  appels: ResumeAppels,
): { readonly jour: string; readonly motif: MotifEcheance } | null {
  if (etape.type !== "contrat-envoye") return null;
  const d = appels.dernier;
  if (!d) return { jour: jourParisPlus(etape.le, JOURS_AVANT_APPEL), motif: "premier" };
  if (d.decision === "clore" || d.revoirLe === null) {
    // Classé puis rouvert : l'origine redevient la date du contrat, le candidat revient aussitôt.
    return { jour: jourParisPlus(etape.le, JOURS_AVANT_APPEL), motif: "rouvert" };
  }
  return { jour: d.revoirLe, motif: d.decision === "va_signer" ? "verification" : "rappel" };
}

export function estAAppeler(etape: EtapeSuivi, appels: ResumeAppels, maintenant: Date): boolean {
  const e = echeanceAppel(etape, appels);
  return e !== null && e.jour <= jourParis(maintenant);
}

/** Premier appel : trois décisions ; ensuite la décision est définitive (« Il signe » ou « Clore »). */
export function decisionsPermises(nombreAppels: number): readonly DecisionAppel[] {
  return nombreAppels <= 0 ? DECISIONS_APPEL : ["va_signer", "clore"];
}

/** Clé d'idempotence de l'alerte : une par échéance (une nouvelle après chaque appel noté). */
export function cleAlerte(apporteurId: string, appels: ResumeAppels): string {
  return appels.dernier
    ? `apporteur-a-appeler-${apporteurId}-appel-${appels.dernier.id}`
    : `apporteur-a-appeler-${apporteurId}`;
}
