/**
 * Factures « en retard » : UNE règle pour la tuile, les tranches, le filtre de la liste, le badge
 * d'une ligne et la fiche client. Module PUR.
 *
 * Elle se lit sur le JOUR DE PARIS : le jour même de l'échéance n'est pas en retard. Le statut
 * stocké (`en_retard`, posé par une tâche quotidienne) ne décide que pour une facture SANS
 * échéance, où c'est la seule information (cas anormal, que la tâche répare).
 */

import { dayKeyInParis } from "@/lib/calendar-grid";
import { resteReclamableCents } from "./facture-vivante";
import { estFactureOuverte } from "./statuts-facture";

export function retardParLaDate(
  f: { statut: string; echeanceAt: Date | null },
  maintenant: Date,
): boolean {
  return f.echeanceAt === null
    ? f.statut === "en_retard"
    : echeanceDepassee(f.echeanceAt, maintenant);
}

export function echeanceDepassee(echeanceAt: Date | null, maintenant: Date): boolean {
  return echeanceAt !== null && dayKeyInParis(echeanceAt) < dayKeyInParis(maintenant);
}

/** Jours civils de Paris écoulés depuis l'échéance (0 le jour même). */
export function joursDeRetard(echeanceAt: Date, maintenant: Date): number {
  const jour = (d: Date): number => Date.parse(`${dayKeyInParis(d)}T00:00:00Z`);
  return Math.round((jour(maintenant) - jour(echeanceAt)) / 86_400_000);
}

export type FactureARetard = Parameters<typeof resteReclamableCents>[0] & {
  statut: string;
  avoirDeId: string | null;
  echeanceAt: Date | null;
};

export function factureEnRetard(f: FactureARetard, maintenant: Date): boolean {
  return (
    f.avoirDeId === null &&
    estFactureOuverte(f.statut) &&
    retardParLaDate(f, maintenant) &&
    resteReclamableCents(f) > 0
  );
}

/**
 * Statut à AFFICHER pour une facture qui a encore un reste à réclamer (ou un statut hors retard) :
 * « en retard » selon la date ; un `en_retard` stocké mais pas échu redevient émise ou
 * partiellement payée. Une facture sans rien à réclamer garde son statut stocké.
 */
export function statutAffiche<S extends string>(
  f: FactureARetard & { statut: S },
  maintenant: Date,
): S | "emise" | "partiellement_payee" | "en_retard" {
  if (factureEnRetard(f, maintenant)) return "en_retard";
  if (f.statut === "en_retard" && resteReclamableCents(f) > 0) {
    return f.payments.some((p) => p.status === undefined || p.status === "succeeded")
      ? "partiellement_payee"
      : "emise";
  }
  return f.statut;
}
