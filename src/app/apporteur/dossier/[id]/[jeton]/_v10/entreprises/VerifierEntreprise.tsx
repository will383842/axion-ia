import { verifierEntrepriseAction } from "../verifier/actions";
import { TEXTES_VERIFIER as T } from "./textes-verifier";

/** Le bloc « Vérifier une entreprise » : un formulaire ordinaire, zéro JavaScript client. Serveur. */
export function VerifierEntreprise({
  id,
  jeton,
  resultat,
}: {
  id: string;
  jeton: string;
  /** `?verification=` brut : toute valeur inconnue est ignorée. */
  resultat?: string | undefined;
}) {
  const message =
    resultat && Object.hasOwn(T.reponses, resultat)
      ? T.reponses[resultat as keyof typeof T.reponses]
      : null;
  return (
    <details
      id="verifier"
      open={message !== null}
      className="bg-paper border-border rounded-2xl border"
    >
      <summary className="focus-visible:outline-terracotta text-terracotta-deep flex min-h-[48px] cursor-pointer items-center rounded-2xl px-4 text-[18px] font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid">
        {T.titre}
      </summary>
      <div className="border-border space-y-3 border-t px-4 py-3 text-[18px]">
        {message ? (
          <p role="status" className="font-bold">
            {message}
          </p>
        ) : null}
        <form action={verifierEntrepriseAction} className="space-y-3">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="jeton" value={jeton} />
          <label className="block">
            <span className="block">{T.siret}</span>
            <input
              name="siret"
              required
              inputMode="numeric"
              autoComplete="off"
              maxLength={20}
              className="border-border focus-visible:outline-terracotta bg-paper mt-1 min-h-[48px] w-full rounded-xl border px-3 text-[18px] focus-visible:outline-2 focus-visible:outline-solid"
            />
          </label>
          <button
            type="submit"
            className="bg-terracotta-deep text-paper focus-visible:outline-terracotta min-h-[48px] w-full rounded-xl px-5 text-[18px] font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid min-[500px]:w-auto"
          >
            {T.bouton}
          </button>
        </form>
      </div>
    </details>
  );
}
