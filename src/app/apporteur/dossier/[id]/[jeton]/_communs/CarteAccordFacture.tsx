// La carte de l'accord « faites la facture de ma prime », commune à l'ancien et au nouvel espace.
// Composant SERVEUR. Un seul geste, aucune case cochée d'avance ; ne pas cliquer n'enlève rien.

import type { DemandeAccord } from "@/features/apporteurs-reseau/accord-facture-prime";
import {
  empreinteAccord,
  phraseAccord,
  POINTS_ACCORD,
  texteAccord,
  TITRE_POINTS_ACCORD,
} from "@/features/apporteurs-reseau/accord-facture-prime-texte";
import { MESSAGE_ACTE_EMPRUNT } from "@/features/apporteurs-reseau/emprunt/message-signature";
import { euros } from "@/features/apporteurs-reseau/regles";

import { autoriserFactureDePrimeAction } from "../mes-commissions/actions-accord-facture";
import { CONTENU_FACTURE, TEXTES_ACCORD as T } from "../mes-commissions/textes-accord";
import { jourEnLettres, jourParisDe } from "@/features/apporteurs-reseau/challenge-regles";

export type IssueAccord = "panne" | "ferme" | "emprunt" | undefined;

const date = (d: Date): string => jourEnLettres(jourParisDe(d), true);

export function CartesAccordFacture({
  demandes,
  id,
  jeton,
  issue,
}: {
  demandes: readonly DemandeAccord[];
  id: string;
  jeton: string;
  issue?: IssueAccord;
}): React.JSX.Element | null {
  if (demandes.length === 0 && !issue) return null;
  const message =
    issue === "panne"
      ? T.panne
      : issue === "ferme"
        ? T.ferme
        : issue === "emprunt"
          ? MESSAGE_ACTE_EMPRUNT
          : null;
  return (
    <div id="accord" className="mt-4 grid scroll-mt-6 gap-4">
      {message ? (
        <p role="alert" className="text-terracotta-deep text-[18px] font-bold">
          {message}
        </p>
      ) : null}
      {demandes.map((d) => (
        <section
          key={d.challengeId}
          data-accord={d.etat}
          className="bg-paper border-terracotta text-fg rounded-2xl border-2 p-5 text-[18px] leading-relaxed"
        >
          {d.montantHtCents !== null ? (
            <h2 className="text-[24px] leading-tight font-extrabold">
              {T.titre(euros(d.montantHtCents))}
            </h2>
          ) : null}
          <p className="text-fg-soft">{T.challenge(d.titre)}</p>
          {d.etat === "deja_recue" ? <p className="mt-2 font-bold">{T.dejaRecue}</p> : null}
          {d.etat === "donne" && d.donneLe ? (
            <>
              <p className="mt-2 font-bold">
                {T.note} {T.noteLe(date(d.donneLe))}
              </p>
              <p>
                {d.attente === "tva"
                  ? T.attenteTva
                  : d.attente === "pieces"
                    ? T.attentePieces
                    : d.attente === "ferme"
                      ? T.ferme
                      : d.montantHtCents === null
                        ? T.preparationSiValidee
                        : T.preparation}
              </p>
            </>
          ) : null}
          {d.etat === "a_donner" || d.etat === "a_verifier" ? (
            <form action={autoriserFactureDePrimeAction} className="mt-2">
              {d.etat === "a_verifier" ? (
                <p>{T.enVerification}</p>
              ) : (
                <p>
                  <strong>{T.sansFacture}</strong> {T.avecAccord}
                </p>
              )}
              <blockquote className="border-border mt-3 border-l-4 pl-4">
                « {phraseAccord(d.titre)} »
              </blockquote>
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="jeton" value={jeton} />
              <input type="hidden" name="challengeId" value={d.challengeId} />
              <input type="hidden" name="empreinte" value={empreinteAccord(texteAccord(d.titre))} />
              <button
                type="submit"
                className="bg-terracotta-deep text-paper focus-visible:outline-terracotta mt-4 min-h-[56px] w-full rounded-full px-6 py-3 text-[19px] font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid sm:w-auto"
              >
                {T.bouton}
              </button>
              <p className="mt-4 font-bold">{TITRE_POINTS_ACCORD}</p>
              <ul className="list-disc pl-6">
                {POINTS_ACCORD.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
              <details className="mt-3">
                <summary className="focus-visible:outline-terracotta min-h-[48px] cursor-pointer focus-visible:outline-2 focus-visible:outline-solid">
                  {T.autreChoix}{" "}
                  <span className="text-terracotta-deep font-bold underline underline-offset-4">
                    {T.voir}
                  </span>
                  .
                </summary>
                <ul className="list-disc pl-6">
                  {CONTENU_FACTURE.map((l) => (
                    <li key={l}>{l}</li>
                  ))}
                </ul>
              </details>
            </form>
          ) : null}
        </section>
      ))}
    </div>
  );
}
