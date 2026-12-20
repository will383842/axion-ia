"use client";
// use-client: case à cocher et choix du lieu (état local avant l'envoi de l'accord)

/**
 * Formulaire de l'accord « page sur le site » depuis l'espace. MÊME case et MÊMES textes qu'à la signature
 * (`CasePageProvisoire`, alimenté par `ACCORD_PROVISOIRE`). La case n'est JAMAIS pré-cochée ; le bouton
 * n'est actif qu'une fois la case cochée et le lieu complet. Le serveur revalide tout.
 */
import { useState } from "react";

import {
  CHOIX_PAGE_PROVISOIRE_VIDE,
  CasePageProvisoire,
  choixPageProvisoireComplet,
  type ChoixPageProvisoire,
} from "../../CasePageProvisoire";
import { accorderSurLeSiteAction } from "./actions";
import { TEXTES_SUR_LE_SITE as T } from "./textes";

const CARTE = "bg-paper border-border rounded-2xl border p-4";

export function FormulaireSurLeSite({
  id,
  jeton,
  departements,
}: {
  id: string;
  jeton: string;
  departements: ReadonlyArray<{ code: string; nom: string }>;
}) {
  const [choix, setChoix] = useState<ChoixPageProvisoire>(CHOIX_PAGE_PROVISOIRE_VIDE);
  const pret = choix.accepte && choixPageProvisoireComplet(choix);
  return (
    <form action={accorderSurLeSiteAction}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="jeton" value={jeton} />
      <CasePageProvisoire
        choix={choix}
        onChange={setChoix}
        departements={departements}
        carte={CARTE}
      />
      <button
        type="submit"
        disabled={!pret}
        className="bg-terracotta mt-5 min-h-[48px] rounded-xl px-5 text-[17px] font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
      >
        {T.bouton}
      </button>
    </form>
  );
}
