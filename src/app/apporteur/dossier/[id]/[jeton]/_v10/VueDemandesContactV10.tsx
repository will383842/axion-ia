// « Mes demandes de contact » au style B. SERVEUR, zéro JavaScript client. Mêmes données, mêmes textes et mêmes
// gestes que la page actuelle (`ma-page/demandes-contact`) : la page lit, cette vue ne fait que présenter.
import type { AccesDemandesContact } from "@/server/equipe/demandes/acces-collaborateur";

import { demanderEffacementDemandesContactAction } from "../ma-page/demandes-contact/actions";
import {
  TEXTES_ACCES_DEMANDES as T,
  libelleDemandeMasquee,
} from "../ma-page/demandes-contact/textes";
import { Bloc } from "./blocs/Bloc";
import { LIEN, LIEN_SOMBRE } from "./compte/CartesCompte";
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
      <Bloc fond="encre">
        <div className="flex items-center justify-between gap-3">
          <p className="text-[18px] leading-relaxed">{T.intro}</p>
          <Icone nom="partager" taille={64} className="shrink-0" />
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
        <Bloc fond="sable">
          <p>{T.vide}</p>
        </Bloc>
      ) : (
        <ul className="grid gap-3">
          {demandes.map((d, i) => (
            <li key={`${i}-${d.recueLe}`}>
              <Bloc fond="blanc">
                {d.masquee ? (
                  // Avant la prise : un titre, la date et l'heure de Paris, rien d'autre.
                  <p className="flex items-center gap-2 font-bold">
                    <Icone nom="cadenas" taille={22} />
                    {libelleDemandeMasquee(new Date(d.recueLe))}
                  </p>
                ) : (
                  <p className="font-bold">
                    {T.recueLe} {jour(d.recueLe)}
                  </p>
                )}
                {d.avecCoordonnees ? (
                  d.masquee ? null : (
                    <ul className="grid gap-1 [overflow-wrap:anywhere]">
                      {d.entreprise ? <li>{d.entreprise}</li> : null}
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
              </Bloc>
            </li>
          ))}
        </ul>
      )}

      <Bloc fond="encre">
        <h2 className="font-extrabold">{T.exportTitre}</h2>
        <p className="leading-relaxed">{T.exportTexte}</p>
        <a href={`${base}/ma-page/demandes-contact/export`} className={`${LIEN_SOMBRE} self-start`}>
          <Icone nom="telecharger" taille={22} />
          {T.exportBouton}
        </a>
      </Bloc>

      <Bloc fond="peche">
        <h2 className="font-extrabold">{T.effacementTitre}</h2>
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
      </Bloc>

      <a href={`${base}/ma-page`} className={`${LIEN} justify-self-start`}>
        {T.retour}
      </a>
    </div>
  );
}
