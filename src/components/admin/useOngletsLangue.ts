"use client";
// use-client: onglets FR / EN d'un formulaire.

import { useState, type FormEvent } from "react";
import { flushSync } from "react-dom";

/**
 * Un champ refusé dans l'onglet caché ne bloque jamais en silence : l'onglet s'ouvre, et le
 * navigateur peut alors montrer son message. Un refus du serveur ouvre aussi l'onglet désigné.
 */
export function useOngletsLangue(etat: object) {
  const [actif, setActif] = useState<"fr" | "en">("fr");

  // Ajusté pendant le rendu (et non dans un effet) à chaque nouvelle réponse du serveur.
  const [etatVu, setEtatVu] = useState(etat);
  if (etatVu !== etat) {
    setEtatVu(etat);
    if ("onglet" in etat && (etat.onglet === "fr" || etat.onglet === "en")) setActif(etat.onglet);
  }

  function panneau(langue: "fr" | "en") {
    return {
      "data-onglet": langue,
      className: actif === langue ? "admin-tab-content" : "admin-tab-content-hidden",
      // Seul le PREMIER champ refusé du formulaire décide de l'onglet ouvert. `flushSync` :
      // le champ doit être visible avant que le navigateur ne cherche à y placer le curseur.
      onInvalidCapture: (e: FormEvent<HTMLDivElement>) => {
        const champ = e.target as HTMLInputElement;
        // `validity` se lit sans redéclencher `invalid` (ce que ferait `checkValidity`).
        const premier = Array.from(champ.form?.elements ?? []).find(
          (el) => "validity" in el && !(el as HTMLInputElement).validity.valid,
        );
        if (premier === champ) {
          flushSync(() => setActif(langue));
        }
      },
    };
  }

  return { actif, setActif, panneau };
}
