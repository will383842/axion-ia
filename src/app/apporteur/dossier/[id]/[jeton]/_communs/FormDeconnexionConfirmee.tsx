"use client";
// use-client: pose la question du V10 avant de couper les liens (la déconnexion est irréversible).

// Le HTML rendu par le serveur est celui d'un formulaire ordinaire. Sans JavaScript, le bouton
// déconnecte comme avant.

import type { ReactNode } from "react";

import { TEXTES_CADRE } from "../_v10/textes-v10/cadre";
import { seDeconnecterAction } from "../actions-deconnexion";

export function FormDeconnexionConfirmee({ children }: { children: ReactNode }) {
  return (
    <form
      action={seDeconnecterAction}
      onSubmit={(e) => {
        const question = `${TEXTES_CADRE.deconnexionQuestion}\n${TEXTES_CADRE.deconnexionExplication}`;
        if (!window.confirm(question)) e.preventDefault();
      }}
    >
      {children}
    </form>
  );
}
