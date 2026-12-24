"use client";
// use-client: confirmation navigateur (onClick + window.confirm) avant une action serveur destructive ou de masse.

import type { ReactNode } from "react";

/**
 * Champs valides ? Sinon le navigateur montre le refus, AVANT toute question. Un texte obligatoire
 * fait d'espaces compte comme vide : les actions serveur le coupent (`trim`) et le refusent.
 */
function formulaireComplet(form: HTMLFormElement): boolean {
  for (const t of form.querySelectorAll<HTMLTextAreaElement>("textarea[required]")) {
    const court = t.value !== "" && t.value.trim().length < Math.max(t.minLength, 1);
    t.setCustomValidity(court ? "Texte trop court (les espaces ne comptent pas)." : "");
    if (court) t.addEventListener("input", () => t.setCustomValidity(""), { once: true });
  }
  return form.reportValidity();
}

/**
 * Bouton de soumission (dans un <form action={serverAction}>) qui demande une
 * confirmation navigateur AVANT d'exécuter l'action serveur.
 *
 * Né dans l'écran des campagnes de génération pour la suppression définitive ;
 * partagé depuis le 2026-09-02 (audit UI de la console) pour toutes les
 * actions de masse ou irréversibles qui partaient au premier clic :
 * « Relancer tous les échecs » (1 462 jobs), « Approuver / Rejeter en masse »,
 * « Tout annuler », « Régénérer le lot tier-1 », « Synchroniser les villes ».
 * Minimal : si l'utilisateur annule, on empêche la soumission du formulaire.
 *
 * ⚠️ `window.confirm` n'apparaît pas dans le DOM : un audit par lecture de la
 * page conclut « aucune confirmation » à tort. La garde est là.
 */
export function ConfirmSubmitButton({
  confirmMessage,
  className,
  title,
  ariaLabel,
  children,
}: {
  confirmMessage: string;
  className?: string;
  title?: string;
  ariaLabel?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="submit"
      title={title}
      aria-label={ariaLabel}
      className={className}
      onClick={(e) => {
        const form = e.currentTarget.form;
        if (form && !formulaireComplet(form)) return e.preventDefault();
        if (!window.confirm(confirmMessage)) e.preventDefault();
      }}
    >
      {children}
    </button>
  );
}
