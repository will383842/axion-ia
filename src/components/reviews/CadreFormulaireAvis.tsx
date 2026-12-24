"use client";
// use-client: garder la saisie après un refus du serveur et amener la personne au message.
// Coquille commune des deux formulaires d'avis à jeton (client, collaborateur).
//
// Avec JavaScript, l'envoi passe par `onSubmit` : le formulaire n'est jamais remis à zéro, la photo choisie
// reste en place. Sans JavaScript, `action` envoie le formulaire et la page revient avec la saisie. React pose
// lui-même la méthode et l'envoi de fichier (`multipart/form-data`) sur une action serveur.

import { startTransition, useActionState, useEffect, useRef, type ReactNode } from "react";
import { HoneypotField } from "@/components/forms/HoneypotField";
import type { ActionFormulaireAvis, SaisieAvis } from "./etat-formulaire";

export interface EnvoiAvis {
  action: ActionFormulaireAvis;
  invitationId: string;
  jeton: string;
  locale: string;
}

export function CadreFormulaireAvis({
  action,
  invitationId,
  jeton,
  locale,
  children,
}: EnvoiAvis & { children: (saisie: SaisieAvis | undefined) => ReactNode }) {
  const [etat, envoyer, enCours] = useActionState(action, null);
  const alerte = useRef<HTMLDivElement>(null);

  // Chaque refus rend un nouvel objet : le message reprend le focus même s'il est identique au précédent.
  useEffect(() => {
    if (etat) alerte.current?.focus();
  }, [etat]);

  return (
    <form
      action={envoyer}
      onSubmit={(e) => {
        e.preventDefault();
        if (enCours) return;
        const donnees = new FormData(e.currentTarget);
        startTransition(() => envoyer(donnees));
      }}
      className="mx-auto max-w-2xl space-y-8"
    >
      {etat ? (
        <div
          ref={alerte}
          role="alert"
          tabIndex={-1}
          className="border-error bg-paper text-error scroll-mt-28 rounded-lg border-2 px-4 py-3 text-sm font-medium"
        >
          <p>{etat.message}</p>
          <p className="text-fg mt-1">Ce que vous avez écrit est toujours là.</p>
        </div>
      ) : null}
      <input type="hidden" name="invitationId" value={invitationId} />
      <input type="hidden" name="jeton" value={jeton} />
      <input type="hidden" name="locale" value={locale} />
      <HoneypotField />
      {children(etat?.saisie)}
      <button
        type="submit"
        aria-disabled={enCours}
        className="bg-terracotta hover:bg-terracotta-deep shadow-card inline-flex h-12 items-center rounded-full px-8 text-base font-semibold text-white aria-disabled:opacity-60"
      >
        {enCours ? "Envoi…" : "Envoyer mon avis"}
      </button>
      <p className="text-fg-muted text-xs">Notre équipe relit votre avis avant de le publier.</p>
    </form>
  );
}
