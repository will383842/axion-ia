// Le corps de la page « Règlement » d'un challenge : texte figé en texte brut. Partagé entre la page
// de l'apporteur et l'aperçu de la console (même composant, pas une copie).

import type { ReactNode } from "react";

export function CorpsReglement({
  reglement,
  arreteLe,
  children,
}: {
  reglement: string;
  /** Jour affiché « dd/mm/aaaa », ou null. */
  arreteLe?: string | null;
  /** Le lien de retour : en aperçu, un texte inerte. */
  children?: ReactNode;
}): React.JSX.Element {
  return (
    <>
      {arreteLe ? (
        <p className="text-fg-soft mt-3 text-[17px]">Challenge arrêté le {arreteLe}</p>
      ) : null}
      <div className="border-border bg-paper mt-5 rounded-2xl border p-5 text-[17px] leading-relaxed whitespace-pre-line">
        {reglement}
      </div>
      {children}
    </>
  );
}
