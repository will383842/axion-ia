"use client";
// use-client: pose la question du V10 avant de couper les liens (la déconnexion est irréversible).

// Posé UNE fois par la mise en page du dossier (et non dans chaque page : poids du bundle). Ne rend
// rien. Sans JavaScript, le bouton déconnecte comme avant. Deux rôles :
//  · espace actuel : la question avant de couper les liens (le nouvel espace a sa propre confirmation) ;
//  · les deux espaces : la sortie par un vrai chargement qui remplace l'entrée d'historique, pour que
//    « Retour » ne réaffiche jamais l'espace (mémoire du routeur, ou cache avant/arrière du navigateur).

import { useEffect } from "react";

import { couperLeLienAction } from "../actions-deconnexion";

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

/** Les boutons qui déconnectent pour de bon (égalité avec les textes vérifiée par essai). */
export const BOUTONS_DE_SORTIE: readonly string[] = [...LIBELLES_DECONNEXION, "Me déconnecter"];
export const PAGE_DE_SORTIE = "/apporteur/dossier/retrouver?deconnecte=1";
/** Le segment de « voir en tant que » (égal à `JETON_EMPRUNT`, module serveur) : on n'y touche pas. */
export const SEGMENT_EMPRUNT = "voir-en-tant-que";

/** « Ce dossier s'est déconnecté dans cet onglet ». L'identifiant seul, jamais le jeton. */
const cleDeSortie = (chemin: string) => `apporteur-sorti:${chemin.split("/")[3] ?? ""}`;

export function sortirParUnVraiChargement(e: Event): void {
  if (e.defaultPrevented) return; // « Annuler » à la question
  const bouton = (e as SubmitEvent).submitter;
  const formulaire = e.target as HTMLFormElement | null;
  if (!formulaire || !BOUTONS_DE_SORTIE.includes(bouton?.textContent?.trim() ?? "")) return;
  const jeton = formulaire.querySelector<HTMLInputElement>('input[name="jeton"]')?.value;
  if (!jeton || jeton === SEGMENT_EMPRUNT) return;
  // React ne doit pas envoyer le formulaire : sa redirection resterait dans l'application.
  e.preventDefault();
  e.stopImmediatePropagation();
  const donnees = new FormData(formulaire);
  const cle = cleDeSortie(window.location.pathname);
  void couperLeLienAction(donnees).then(
    () => {
      try {
        window.sessionStorage.setItem(cle, "1");
      } catch {
        /* stockage refusé : le vrai chargement suffit */
      }
      window.location.replace(PAGE_DE_SORTIE);
    },
    // Coupure non confirmée : on ne dit pas « déconnecté », on recharge la page telle qu'elle est.
    () => window.location.reload(),
  );
}

/** Page ressortie du cache du navigateur après une déconnexion : on la cache et on la redemande. */
export function rechargerSiSorti(e: PageTransitionEvent): void {
  if (!e.persisted) return;
  let sorti = false;
  try {
    sorti = window.sessionStorage.getItem(cleDeSortie(window.location.pathname)) !== null;
  } catch {
    /* stockage refusé */
  }
  if (!sorti) return;
  document.documentElement.style.visibility = "hidden";
  window.location.reload();
}

function surEnvoi(e: Event): void {
  demanderAvantDeconnexion(e);
  sortirParUnVraiChargement(e);
}

export function GardeDeconnexion(): null {
  useEffect(() => {
    // En capture sur `window` : avant que React ne traite l'envoi du formulaire.
    window.addEventListener("submit", surEnvoi, true);
    window.addEventListener("pageshow", rechargerSiSorti);
    return () => {
      window.removeEventListener("submit", surEnvoi, true);
      // `pageshow` reste posé : la page quittée peut revenir du cache du navigateur.
    };
  }, []);
  return null;
}
