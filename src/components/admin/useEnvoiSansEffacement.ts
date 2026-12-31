"use client";
// use-client: envoi d'un formulaire sans que React ne le remette à zéro.

import { startTransition, useEffect, useRef, type FormEvent } from "react";

/**
 * React 19 remet un `<form action={…}>` à ses valeurs initiales dès la fin de l'action, même
 * refusée : toute la saisie était perdue. On envoie donc par `onSubmit` + transition. `action`
 * reste posé sur le formulaire (envoi avant hydratation) ; `preventDefault` l'écarte ensuite.
 * Après une CRÉATION réussie, le formulaire est vidé comme avant.
 */
export function useEnvoiSansEffacement(
  envoyer: (donnees: FormData) => void,
  etat: { ok: boolean; created?: boolean },
) {
  const ref = useRef<HTMLFormElement | null>(null);

  useEffect(() => {
    if (etat.ok && etat.created) ref.current?.reset();
  }, [etat]);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const donnees = new FormData(e.currentTarget);
    startTransition(() => envoyer(donnees));
  }

  return { ref, onSubmit };
}
