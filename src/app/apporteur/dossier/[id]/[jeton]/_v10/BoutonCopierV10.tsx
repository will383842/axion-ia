"use client"; // use-client: copie dans le presse-papiers. Sans JavaScript, le texte se sélectionne à la main.

import { useState } from "react";

import { Icone } from "./icones";
import { TEXTES_OUTILS as T } from "./textes-v10/outils";

export function BoutonCopierV10({ texte, nom }: { texte: string; nom: string }) {
  const [etat, setEtat] = useState<"repos" | "copie" | "refus">("repos");
  const geste = async () => {
    try {
      await navigator.clipboard.writeText(texte);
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
        aria-label={etat === "copie" ? T.copie : nom}
        aria-live="polite"
        className="bg-terracotta-deep text-paper focus-visible:outline-terracotta inline-flex min-h-[56px] items-center justify-center gap-2 self-start rounded-full px-5 text-[18px] font-bold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-solid"
      >
        <Icone nom={etat === "copie" ? "coche" : "copier"} taille={20} />
        {etat === "copie" ? T.copie : T.copier}
      </button>
      {etat === "refus" ? (
        <p role="alert" className="text-danger text-[18px] font-semibold">
          {T.copieRefusee}
        </p>
      ) : null}
    </>
  );
}
