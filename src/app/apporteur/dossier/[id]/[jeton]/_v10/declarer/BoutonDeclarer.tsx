// « Déclarer cette entreprise » : serveur, formulaire ordinaire (marche sans JavaScript).

import { TEXTES_ENTREPRISES as T } from "../textes-v10/entreprises";
import { declarerDepuisAction } from "./actions";

export function BoutonDeclarer({
  id,
  jeton,
  siret,
  denomination = "",
  demandeId,
}: {
  id: string;
  jeton: string;
  siret?: string;
  denomination?: string;
  demandeId?: string;
}) {
  return (
    <form action={declarerDepuisAction}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="jeton" value={jeton} />
      {demandeId ? <input type="hidden" name="demandeId" value={demandeId} /> : null}
      {siret ? <input type="hidden" name="siret" value={siret} /> : null}
      {denomination ? <input type="hidden" name="denomination" value={denomination} /> : null}
      <button
        type="submit"
        className="bg-terracotta-deep text-paper focus-visible:outline-terracotta inline-flex min-h-[48px] items-center justify-center rounded-xl px-5 text-[18px] font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid"
      >
        {T.declarerCette}
        {denomination ? <span className="sr-only"> : {denomination}</span> : null}
      </button>
    </form>
  );
}
