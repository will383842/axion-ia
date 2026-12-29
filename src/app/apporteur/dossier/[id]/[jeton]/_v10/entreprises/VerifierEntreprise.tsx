import { cookies } from "next/headers";

import { DeclarerOuVoir } from "../declarer/DeclarerOuVoir";
import { verifierEntrepriseAction } from "../verifier/actions";
import { COOKIE_VERIFICATION, TEXTES_VERIFIER as T } from "./textes-verifier";

/**
 * Le bloc « Vérifier une entreprise » : un formulaire ordinaire (il marche sans JavaScript). Serveur.
 * La réponse ne s'affiche que si elle vient d'être calculée (cookie court posé par l'action).
 */
export async function VerifierEntreprise({
  id,
  jeton,
  resultat,
}: {
  id: string;
  jeton: string;
  /** `?verification=` brut : toute valeur inconnue est ignorée. */
  resultat?: string | undefined;
}) {
  const rappel = (await cookies()).get(COOKIE_VERIFICATION)?.value ?? "";
  const [code, numero] = rappel.split(":");
  const message =
    code && code === resultat && Object.hasOwn(T.reponses, code)
      ? T.reponses[code as keyof typeof T.reponses]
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
        {/* Toujours rendue : un lecteur d'écran n'annonce que les changements d'une zone déjà là. */}
        <p
          id="verifier-reponse"
          role="status"
          tabIndex={-1}
          className="focus-visible:outline-terracotta empty:!m-0 focus-visible:outline-2 focus-visible:outline-solid"
        >
          {message ? (
            <>
              <span className="block font-bold">{message}</span>
              {numero && /^\d{14}$/.test(numero) ? (
                <span className="block">
                  {T.numeroVerifie} {numero.replace(/^(\d{3})(\d{3})(\d{3})/, "$1 $2 $3 ")}
                </span>
              ) : null}
            </>
          ) : null}
        </p>
        {message && (code === "disponible" || code === "deja_a_vous") ? (
          <DeclarerOuVoir
            id={id}
            jeton={jeton}
            siret={numero && /^\d{14}$/.test(numero) ? numero : null}
            disponibilite={code}
          />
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
          <p id="verifier-attente">{T.attente}</p>
          <button
            type="submit"
            aria-describedby="verifier-attente"
            className="bg-terracotta-deep text-paper focus-visible:outline-terracotta min-h-[48px] w-full rounded-xl px-5 text-[18px] font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid min-[500px]:w-auto"
          >
            {T.bouton}
          </button>
        </form>
      </div>
    </details>
  );
}
