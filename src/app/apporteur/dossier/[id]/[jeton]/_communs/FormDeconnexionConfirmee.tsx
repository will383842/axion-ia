"use client";
// use-client: pose la question du V10 avant de couper les liens (la déconnexion est irréversible).

// Le HTML rendu par le serveur est celui d'un formulaire ordinaire. Sans JavaScript, le bouton
// déconnecte comme avant.

import type { ReactNode } from "react";

import { seDeconnecterAction } from "../actions-deconnexion";
import { QUESTION_DECONNEXION } from "./textes-communs";

export function FormDeconnexionConfirmee({ children }: { children: ReactNode }) {
  return (
    <form
      action={seDeconnecterAction}
      onSubmit={(e) => {
        if (!window.confirm(QUESTION_DECONNEXION)) e.preventDefault();
      }}
    >
      {children}
    </form>
  );
}
