"use client";
// use-client: copie dans le presse-papiers. Sans JavaScript, le texte reste affiché et se sélectionne à la main.

import { useState } from "react";

export function BoutonCopier({
  texte,
  libelle,
  copie,
}: {
  texte: string;
  libelle: string;
  copie: string;
}) {
  const [fait, setFait] = useState(false);
  async function copier() {
    try {
      await navigator.clipboard.writeText(texte);
      setFait(true);
    } catch {
      setFait(false);
    }
  }
  return (
    <button
      type="button"
      onClick={copier}
      aria-live="polite"
      className="border-terracotta text-terracotta-deep hover:bg-terracotta-soft focus-visible:outline-terracotta mt-3 inline-flex min-h-[48px] items-center justify-center rounded-2xl border-2 px-5 text-[17px] font-bold focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid"
    >
      {fait ? copie : libelle}
    </button>
  );
}
