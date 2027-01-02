/**
 * La phrase d'état d'une déclaration dans le NOUVEL espace. Mêmes règles que `textes-declaration.ts`
 * (l'espace actuel, inchangé), avec les mots de `LIBELLE_ETAT_DECLARATION_V10`.
 */

import {
  LIBELLE_ETAT_DECLARATION_V10 as L,
  type EtatDeclaration,
} from "@/features/apporteurs-reseau/declaration-libelles";

import { TEXTES_DECLARATION } from "../../textes-declaration";

const T = {
  /** Tant que l'équipe n'a pas répondu : la date due par le contrat, au conditionnel. */
  enVerification: (date: string) =>
    `Reçue. Nous vérifions. Si elle est libre, elle vous est réservée jusqu'au ${date}.`,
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
  if (etat === "a_l_etude") return T.enVerification(d);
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
  if (jusquAu && typeof joursRestants === "number" && etat === "reservee")
    return joursRestants === 0
      ? `${L.reservee} · ${TEXTES_DECLARATION.dernierJour}`
      : `${L.reservee} · ${TEXTES_DECLARATION.resteJours(joursRestants, formatDate(jusquAu))}`;
  return texteEtatV10(etat, jusquAu, formatDate);
}
