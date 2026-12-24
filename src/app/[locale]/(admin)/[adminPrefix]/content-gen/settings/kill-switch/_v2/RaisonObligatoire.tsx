"use client";
// use-client: validité calculée à la frappe (setCustomValidity), et refus d'un formulaire incomplet avant la question.

import type { ComponentProps, ReactNode } from "react";

/**
 * <textarea> obligatoire où les espaces ne comptent pas : l'action serveur coupe le texte (`trim`),
 * le navigateur doit donc refuser « trois espaces » lui aussi, avant toute question de confirmation.
 */
export function TexteObligatoire({
  id,
  minLength = 1,
  ...reste
}: Omit<ComponentProps<"textarea">, "id" | "required" | "onChange"> & { readonly id: string }) {
  return (
    <textarea
      {...reste}
      id={id}
      required
      minLength={minLength}
      onChange={({ target: t }) =>
        t.setCustomValidity(
          t.value && t.value.trim().length < minLength
            ? "Texte trop court (les espaces ne comptent pas)."
            : "",
        )
      }
    />
  );
}

/**
 * Entoure le bouton d'arrêt : si la raison manque, le navigateur montre le refus et la question de
 * confirmation du bouton n'est jamais posée. Propre à cet écran : le bouton partagé est recopié dans
 * une vingtaine de pages, chaque octet y compte vingt fois dans le poids de la console.
 */
export function RefusAvantQuestion({ children }: { readonly children: ReactNode }) {
  return (
    <div
      onClickCapture={(e) => {
        const bouton = (e.target as Element).closest("button");
        if (bouton?.form?.reportValidity() === false) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
    >
      {children}
    </div>
  );
}
