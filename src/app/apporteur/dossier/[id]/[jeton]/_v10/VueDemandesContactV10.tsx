// « Mes demandes de contact » au style B. SERVEUR, zéro JavaScript client. Mêmes données, mêmes textes et mêmes
// gestes que la page actuelle (`ma-page/demandes-contact`) : la page lit, cette vue ne fait que présenter.
import type { AccesDemandesContact } from "@/server/equipe/demandes/acces-collaborateur";

import { demanderEffacementDemandesContactAction } from "../ma-page/demandes-contact/actions";
import {
  TEXTES_ACCES_DEMANDES as T,
  libelleDemandeMasquee,
} from "../ma-page/demandes-contact/textes";
import { Bloc } from "./blocs/Bloc";
import { Chevron } from "./blocs/Chevron";
import { Enveloppe } from "./blocs/dessins";
import { BOUTON_SAFRAN, CarteCompte, LIEN } from "./compte/CartesCompte";
import { Icone } from "./icones";

const jour = (iso: string) =>
  new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "Europe/Paris" }).format(
    new Date(iso),
  );

export function VueDemandesContactV10({
  id,
  jeton,
  base,
  demandes,
  ok,
  erreur,
}: {
  id: string;
  jeton: string;
  base: string;
  /** `null` : la lecture a échoué. */
  demandes: AccesDemandesContact["demandes"] | null;
  /** `?ok=` et `?e=` bruts : seuls les codes connus affichent un texte. */
  ok?: string | undefined;
  erreur?: string | undefined;
}): React.JSX.Element {
  const messagesErreur: Record<string, string> = {
    emprunt: T.emprunt,
    partiel: T.effacementPartiel,
    confirmer: T.confirmerManque,
    erreur: T.erreur,
  };
  const alerte = erreur && Object.hasOwn(messagesErreur, erreur) ? messagesErreur[erreur] : null;
  return (
    <div data-v10="demandes-contact" className="mt-4 grid gap-4 md:gap-5">
      <Bloc fond="encre" className="sb-tete">
        <h1 className="sb-titre-page">
          {T.titre.slice(0, T.titre.lastIndexOf(" ") + 1)}
          <em data-accent="">{T.titre.slice(T.titre.lastIndexOf(" ") + 1)}</em>
        </h1>
        <div className="flex items-center justify-between gap-3">
          <p className="text-[18px] leading-relaxed">{T.intro}</p>
          <Enveloppe className="w-24 shrink-0 min-[900px]:w-32" />
        </div>
      </Bloc>

      {ok === "effacement" ? (
        <Bloc fond="vertdoux">
          <p role="status">{T.effacementOk}</p>
        </Bloc>
      ) : null}
      {alerte ? (
        <Bloc fond="pechevif">
          <p role="alert">{alerte}</p>
        </Bloc>
      ) : null}

      {demandes === null ? (
        <Bloc fond="sable">
          <p>{T.erreur}</p>
        </Bloc>
      ) : demandes.length === 0 ? (
        <Bloc fond="peche" className="items-center py-8! text-center">
          <Enveloppe className="w-28" />
          <p className="text-[20px] font-bold">{T.vide}</p>
        </Bloc>
      ) : (
        <ul className="grid gap-3">
          {demandes.map((d, i) => (
            <li key={`${i}-${d.recueLe}`}>
              {/* Repliée : qui et quand ; les coordonnées et le message s'ouvrent. */}
              <Bloc fond="blanc" className="!p-0">
                <details className="group">
                  <summary className="focus-visible:outline-terracotta flex min-h-[64px] cursor-pointer list-none items-center justify-between gap-3 px-4 py-2 font-bold focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-solid [&::-webkit-details-marker]:hidden">
                    <span className="min-w-0 [overflow-wrap:anywhere]">
                      {d.masquee ? (
                        // Avant la prise : un titre, la date et l'heure de Paris, rien d'autre.
                        <span className="flex items-center gap-2">
                          <Icone nom="cadenas" taille={22} />
                          {libelleDemandeMasquee(new Date(d.recueLe))}
                        </span>
                      ) : (
                        <>
                          {d.avecCoordonnees && d.entreprise ? (
                            <span className="block">{d.entreprise}</span>
                          ) : null}
                          <span className="block font-semibold">
                            {T.recueLe} {jour(d.recueLe)}
                          </span>
                        </>
                      )}
                    </span>
                    <Chevron />
                  </summary>
                  <div className="px-4 pb-4">
                    {d.avecCoordonnees ? (
                      d.masquee ? null : (
                        <ul className="grid gap-1 [overflow-wrap:anywhere]">
                          {d.contact ? <li>{d.contact}</li> : null}
                          {d.telephone ? <li>{d.telephone}</li> : null}
                          {d.email ? <li>{d.email}</li> : null}
                          {d.ville ? <li>{d.ville}</li> : null}
                          {d.message ? <li>{d.message}</li> : null}
                        </ul>
                      )
                    ) : (
                      <p>{T.sansCoordonnees}</p>
                    )}
                  </div>
                </details>
              </Bloc>
            </li>
          ))}
        </ul>
      )}

      <div className="grid gap-4 min-[900px]:grid-cols-2 min-[900px]:items-start">
        <CarteCompte icone="telecharger" titre={T.exportTitre} repli>
          <p className="leading-relaxed">{T.exportTexte}</p>
          <a href={`${base}/ma-page/demandes-contact/export`} className={BOUTON_SAFRAN}>
            <Icone nom="telecharger" taille={22} />
            {T.exportBouton}
          </a>
        </CarteCompte>

        {/* Un retour d'erreur rouvre le bloc : la case et le bouton sont sous les yeux. */}
        <CarteCompte icone="cadenas" titre={T.effacementTitre} repli ouvert={alerte !== null}>
          <p className="leading-relaxed">{T.effacementTexte}</p>
          <form action={demanderEffacementDemandesContactAction} className="grid gap-3">
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="jeton" value={jeton} />
            <label className="flex items-start gap-3">
              <input
                type="checkbox"
                name="confirme"
                value="oui"
                required
                className="accent-terracotta mt-1 size-6 shrink-0"
              />
              <span>{T.effacementConfirmation}</span>
            </label>
            <button
              type="submit"
              className="bg-ink text-mocha-fg min-h-[56px] cursor-pointer justify-self-start rounded-full px-6 text-[19px] font-bold"
            >
              {T.effacementBouton}
            </button>
          </form>
        </CarteCompte>
      </div>

      <a href={`${base}/ma-page`} className={`${LIEN} justify-self-start`}>
        Retour à Ma page web
      </a>
    </div>
  );
}
