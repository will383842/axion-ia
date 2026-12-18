// [DEM-1e] « J'ai parlé au client » : une confirmation native (`<details>`), sans JavaScript.
import { formulaireEssaiPersonne, formulaireRappelPersonne } from "./actions";
import { TEXTES_DEMANDES as T } from "./textes-demandes";

export function BoutonRappel({
  id,
  jeton,
  demandeId,
  entreprise,
  retour,
  message,
}: {
  id: string;
  jeton: string;
  demandeId: string;
  entreprise: string;
  retour: string;
  /** Message rendu par l'action pour cette demande (refus), sinon rien. */
  message?: string | null;
}) {
  return (
    <div className="mt-3">
      {message ? (
        <p role="alert" className="text-terracotta-deep mb-2 text-[16px] font-bold">
          {message}
        </p>
      ) : null}
      <details className="border-border rounded-xl border bg-white">
        <summary className="text-terracotta-deep flex min-h-[48px] cursor-pointer items-center px-4 text-[17px] font-bold">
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
        </form>
      </details>
      <form action={formulaireEssaiPersonne} className="mt-2">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="jeton" value={jeton} />
        <input type="hidden" name="demandeId" value={demandeId} />
        <button
          type="submit"
          className="text-terracotta-deep border-border min-h-[48px] w-full rounded-xl border bg-white px-4 text-left text-[17px] font-bold"
        >
          {T.essai}
        </button>
      </form>
      <p className="text-fg-soft mt-2 text-[16px]">{T.pasDeReponse}</p>
      <p className="text-fg-soft mt-2 text-[14px]">{T.sousBouton}</p>
    </div>
  );
}
