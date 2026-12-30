"use client";
// use-client: partage du téléphone (repli sur la copie). Sans JavaScript, l'adresse reste affichée.

import { useState } from "react";

export function PartagerAdresse({
  adresse,
  libelle,
  copie,
}: {
  adresse: string;
  libelle: string;
  /** Dit quand l'appareil n'a pas de partage : l'adresse a été copiée. */
  copie: string;
}) {
  const [copiee, setCopiee] = useState(false);
  async function partager() {
    try {
      if (typeof navigator.share === "function") await navigator.share({ url: adresse });
      else {
        await navigator.clipboard.writeText(adresse);
        setCopiee(true);
      }
    } catch {
      /* partage annulé ou refusé : l'adresse reste affichée au-dessus */
    }
  }
  return (
    <button
      type="button"
      onClick={partager}
      aria-live="polite"
      className="bg-terracotta hover:bg-terracotta-deep focus-visible:outline-terracotta mt-3 inline-flex min-h-[48px] items-center justify-center rounded-2xl px-5 text-[18px] font-bold text-white focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid"
    >
      {copiee ? copie : libelle}
    </button>
  );
}
