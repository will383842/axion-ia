// [DEM-1e] « J'ai parlé au client » : une confirmation native (`<details>`), sans JavaScript.
import { hhmm, jjmm } from "./format";
import { formulaireEssaiPersonne, formulaireRappelPersonne } from "./actions";
import { TEXTES_DEMANDES as T } from "./textes-demandes";

export function BoutonRappel({
  id,
  jeton,
  demandeId,
  entreprise,
  retour,
  essaiAt = null,
  avecEssai = true,
}: {
  id: string;
  jeton: string;
  demandeId: string;
  entreprise: string;
  retour: string;
  /** Dernier « J'ai essayé » noté (événement de journal) : la note remplace le bouton. */
  essaiAt?: Date | null;
  /** Faux : pas de bouton « J'ai essayé » (demande reprise : le serveur le refuse). */
  avecEssai?: boolean;
}) {
  return (
    <div className="mt-3">
      <details className="border-border rounded-xl border bg-white">
        <summary className="bg-terracotta flex min-h-[48px] cursor-pointer items-center rounded-xl px-4 text-[17px] font-bold text-white">
          {T.bouton}
        </summary>
        <form action={formulaireRappelPersonne} className="px-4 pb-4">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="jeton" value={jeton} />
          <input type="hidden" name="demandeId" value={demandeId} />
          <p className="text-[16px]">{T.confirmer(entreprise)}</p>
          <div className="mt-2 flex flex-wrap items-center gap-4">
            <button
              type="submit"
              className="bg-terracotta min-h-[48px] rounded-xl px-4 text-[17px] font-bold text-white"
            >
              {T.confirmerOui}
            </button>
            <a
              href={retour}
              className="text-terracotta-deep inline-flex min-h-[48px] items-center text-[17px] font-bold underline underline-offset-4"
            >
              {T.annuler}
            </a>
          </div>
          <p className="text-fg-soft mt-2 text-[14px]">{T.sousBouton}</p>
        </form>
      </details>
      {avecEssai && !essaiAt ? (
        <p className="text-fg-soft mt-2 text-[16px]">{T.pasDeReponse}</p>
      ) : null}
      {avecEssai && essaiAt ? (
        <p className="text-fg mt-2 text-[16px] font-semibold">
          {T.essaiNote(jjmm(essaiAt), hhmm(essaiAt))}
        </p>
      ) : null}
      {avecEssai && !essaiAt ? (
        <form action={formulaireEssaiPersonne} className="mt-2">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="jeton" value={jeton} />
          <input type="hidden" name="demandeId" value={demandeId} />
          <button
            type="submit"
            className="text-fg-soft border-border min-h-[44px] rounded-lg border bg-transparent px-3 text-left text-[16px] font-medium"
          >
            {T.essai}
          </button>
        </form>
      ) : null}
    </div>
  );
}
