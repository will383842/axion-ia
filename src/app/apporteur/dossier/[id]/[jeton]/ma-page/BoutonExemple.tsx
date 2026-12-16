"use client";
// use-client: « Reprendre cet exemple » copie l'exemple dans le champ de la question (à adapter ensuite).
// Le champ est retrouvé par son identifiant ; un événement « input » est émis pour que l'assistant (étape
// « remplie ») et le compteur du navigateur voient la nouvelle valeur. Sans JavaScript, l'exemple reste affiché.

import { useState } from "react";

export function BoutonExemple({
  cible,
  texte,
  libelle,
  fait,
}: {
  cible: string;
  texte: string;
  libelle: string;
  fait: string;
}) {
  const [repris, setRepris] = useState(false);
  function reprendre() {
    const champ = document.getElementById(cible) as HTMLInputElement | HTMLTextAreaElement | null;
    if (!champ) return;
    const max = champ.maxLength > 0 ? champ.maxLength : texte.length;
    champ.value = texte.slice(0, max);
    champ.dispatchEvent(new Event("input", { bubbles: true }));
    champ.focus();
    setRepris(true);
  }
  return (
    <button
      type="button"
      onClick={reprendre}
      aria-live="polite"
      className="border-terracotta text-terracotta-deep hover:bg-terracotta-soft focus-visible:outline-terracotta mt-2 inline-flex min-h-[48px] items-center justify-center rounded-2xl border-2 px-5 text-[18px] font-bold focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid"
    >
      {repris ? fait : libelle}
    </button>
  );
}
