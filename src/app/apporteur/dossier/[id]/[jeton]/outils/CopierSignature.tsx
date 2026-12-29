"use client"; // use-client: copie dans le presse-papiers (mise en forme gardée). Sans JavaScript : à la main.

import { useState } from "react";

export function CopierSignature({
  texte,
  html,
  libelle,
  copie,
  refus,
}: {
  texte: string;
  html: string;
  libelle: string;
  copie: string;
  refus: string;
}) {
  const [etat, setEtat] = useState<"repos" | "copie" | "refus">("repos");
  const geste = async () => {
    try {
      if ("ClipboardItem" in window) {
        await navigator.clipboard.write([
          new ClipboardItem({
            "text/html": new Blob([html], { type: "text/html" }),
            "text/plain": new Blob([texte], { type: "text/plain" }),
          }),
        ]);
      } else await navigator.clipboard.writeText(texte);
      setEtat("copie");
      setTimeout(() => setEtat("repos"), 2500);
    } catch {
      setEtat("refus");
    }
  };
  return (
    <>
      <button
        type="button"
        onClick={geste}
        aria-live="polite"
        className="bg-terracotta-deep text-paper focus-visible:outline-terracotta inline-flex min-h-[56px] items-center justify-center self-start justify-self-start rounded-full px-5 text-[18px] font-bold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-solid"
      >
        {etat === "copie" ? copie : libelle}
      </button>
      {etat === "refus" ? (
        <p role="alert" className="text-danger text-[18px] font-semibold">
          {refus}
        </p>
      ) : null}
    </>
  );
}
