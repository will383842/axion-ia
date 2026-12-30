/**
 * La phrase d'état d'une déclaration dans le NOUVEL espace. Mêmes règles que `textes-declaration.ts`
 * (l'espace actuel, inchangé), avec les mots de `LIBELLE_ETAT_DECLARATION_V10`.
 */

import {
  LIBELLE_ETAT_DECLARATION_V10 as L,
  type EtatDeclaration,
} from "@/features/apporteurs-reseau/declaration-libelles";

import { TEXTES_DECLARATION } from "../../textes-declaration";

/** Tant que l'équipe n'a pas répondu : la date et les jours dus par le contrat, au conditionnel. */
const T = {
  siAVous: (date: string) => `si la réservation vous revient, elle court jusqu'au ${date}`,
  reste: (n: number, date: string) =>
    `si la réservation vous revient, il reste ${n} ${n > 1 ? "jours" : "jour"} (jusqu'au ${date})`,
  dernierJour: "si la réservation vous revient, c'est le dernier jour",
  protegeeDepuis: (date: string) => `depuis le ${date}`,
} as const;

export function texteEtatV10(
  etat: EtatDeclaration,
  jusquAu: Date | null,
  formatDate: (d: Date) => string,
  valideeLe?: Date | null,
): string {
  const base = L[etat];
  if (!jusquAu) return base;
  const d = formatDate(jusquAu);
  if (etat === "terminee" || etat === "expiree") return `${base} ${TEXTES_DECLARATION.leDate(d)}`;
  if (etat === "validee")
    return `${valideeLe ? `${base} ${T.protegeeDepuis(formatDate(valideeLe))}` : base}, ${TEXTES_DECLARATION.aVousJusquAu(d)}`;
  if (etat === "a_l_etude") return `${base} · ${T.siAVous(d)}`;
  return `${base} ${TEXTES_DECLARATION.jusquAu(d)}`;
}

export function texteEtatAvecResteV10(
  etat: EtatDeclaration,
  jusquAu: Date | null,
  joursRestants: number | null | undefined,
  formatDate: (d: Date) => string,
  rendezVousPris?: boolean,
): string {
  if (etat === "reservee" && rendezVousPris)
    return `${L.reservee} · ${TEXTES_DECLARATION.rendezVousPris}`;
  if (jusquAu && typeof joursRestants === "number") {
    if (etat === "reservee")
      return joursRestants === 0
        ? `${L.reservee} · ${TEXTES_DECLARATION.dernierJour}`
        : `${L.reservee} · ${TEXTES_DECLARATION.resteJours(joursRestants, formatDate(jusquAu))}`;
    if (etat === "a_l_etude")
      return joursRestants === 0
        ? `${L.a_l_etude} · ${T.dernierJour}`
        : `${L.a_l_etude} · ${T.reste(joursRestants, formatDate(jusquAu))}`;
  }
  return texteEtatV10(etat, jusquAu, formatDate);
}
