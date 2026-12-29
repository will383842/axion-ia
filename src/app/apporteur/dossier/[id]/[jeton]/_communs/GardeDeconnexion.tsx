"use client";
// use-client: pose la question du V10 avant de couper les liens (la déconnexion est irréversible).

// Posé UNE fois par la mise en page du dossier (et non dans chaque page : poids du bundle). Ne rend
// rien. Sans JavaScript, le bouton déconnecte comme avant. Le nouvel espace a sa propre confirmation,
// avec un autre libellé de bouton : il n'est pas concerné.

import { useEffect } from "react";

import { QUESTION_DECONNEXION } from "./textes-communs";

/** Libellés des deux boutons de l'espace actuel (égalité avec `TEXTES_ESPACE` vérifiée par essai). */
export const LIBELLES_DECONNEXION: readonly string[] = ["Se déconnecter", "Quitter"];

export function demanderAvantDeconnexion(e: Event): void {
  const bouton = (e as SubmitEvent).submitter;
  const formulaire = e.target as HTMLFormElement | null;
  if (!LIBELLES_DECONNEXION.includes(bouton?.textContent?.trim() ?? "")) return;
  if (!formulaire?.querySelector('input[name="jeton"]')) return;
  if (!window.confirm(QUESTION_DECONNEXION)) e.preventDefault();
}

export function GardeDeconnexion(): null {
  useEffect(() => {
    // En capture sur `window` : avant que React ne traite l'envoi du formulaire.
    window.addEventListener("submit", demanderAvantDeconnexion, true);
    return () => window.removeEventListener("submit", demanderAvantDeconnexion, true);
  }, []);
  return null;
}
