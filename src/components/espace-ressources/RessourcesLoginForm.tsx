"use client";
// use-client: formulaire de connexion passwordless espace ressources (useActionState).

import { useActionState, useEffect, useRef, useState } from "react";
import {
  sendRessourcesMagicLinkAction,
  type RessourcesAuthState,
} from "@/server/actions/ressources/auth.actions";

/**
 * `v2027` : habillage de la maquette (carte, champ, bouton, message) ; `avant` (message d'état) et `apres`
 * (ligne d'aide) sont posés dans la carte, `entete` (titre de la page) au-dessus. Après l'envoi, l'écran « Votre lien
 * est parti » remplace le tout, avec le message de l'action : le même pour toute adresse, connue ou non.
 * Même action, mêmes champs. Sans `v2027` : le formulaire actuel.
 */
export function RessourcesLoginForm({
  v2027 = false,
  entete = null,
  avant = null,
  apres = null,
}: {
  v2027?: boolean;
  entete?: React.ReactNode;
  avant?: React.ReactNode;
  apres?: React.ReactNode;
} = {}): React.ReactElement {
  const [state, formAction, pending] = useActionState<RessourcesAuthState | undefined, FormData>(
    sendRessourcesMagicLinkAction,
    undefined,
  );

  // Envoi dont la personne a quitté l'écran (« Saisir une autre adresse ») : on revient au formulaire, vide.
  const [quitte, setQuitte] = useState<RessourcesAuthState | null>(null);
  const titre = useRef<HTMLHeadingElement>(null);
  const champ = useRef<HTMLInputElement>(null);
  const envoye = v2027 && state?.ok === true && state !== quitte;

  // Le bouton activé disparaît avec son écran : le clavier suit le contenu qui le remplace.
  useEffect(() => {
    if (envoye) titre.current?.focus();
    else if (quitte !== null) champ.current?.focus();
  }, [envoye, quitte]);

  if (envoye) {
    return (
      <section className="etat ok">
        <span className="ico">
          <svg
            className="i"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            focusable="false"
          >
            <circle cx="12" cy="12" r="9" />
            <path d="M8 12.5l2.7 2.7L16 9.5" />
          </svg>
        </span>
        <h1 ref={titre} tabIndex={-1} className="et-t" aria-describedby="lien-suite">
          Votre lien est parti
        </h1>
        <p id="lien-suite" className="et-l">
          {state.message}
        </p>
        <div className="et-a">
          <button type="button" className="btn s" onClick={() => setQuitte(state)}>
            Saisir une autre adresse
          </button>
        </div>
      </section>
    );
  }

  if (v2027) {
    // Le refus « ce lien ne fonctionne plus » n'a plus de sens une fois un nouveau lien demandé.
    const alerte = quitte === null ? avant : null;
    return (
      <>
        {entete}
        <div className="centre">
          <form action={formAction} className="card">
            {alerte}
            <div className="ch" style={alerte ? undefined : { marginTop: 0 }}>
              <label htmlFor="email">Votre adresse e-mail</label>
              <input
                ref={champ}
                id="email"
                name="email"
                type="email"
                required
                autoComplete="email"
                inputMode="email"
                placeholder="prenom.nom@example.org"
              />
            </div>
            <div className="fin">
              <button type="submit" disabled={pending} className="btn full">
                <svg
                  className="i"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  focusable="false"
                >
                  <rect x="3" y="5" width="18" height="14" rx="2" />
                  <path d="M3 7l9 6 9-6" />
                </svg>
                {pending ? "Envoi…" : "Recevoir mon lien"}
              </button>
            </div>
            {state && !state.ok ? (
              <p role="alert" className="msg err">
                {state.message}
              </p>
            ) : null}
            {apres}
          </form>
        </div>
      </>
    );
  }

  return (
    <form action={formAction} className="space-y-3">
      <label htmlFor="email" className="text-mocha block text-sm font-medium">
        Votre adresse e-mail professionnelle
      </label>
      <input
        id="email"
        name="email"
        type="email"
        required
        autoComplete="email"
        inputMode="email"
        placeholder="prenom.nom@exemple.fr"
        className="border-border focus:border-terracotta block w-full rounded-md border px-3 py-2 text-sm outline-none"
      />
      <button
        type="submit"
        disabled={pending}
        className="bg-terracotta w-full rounded-md px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
      >
        {pending ? "Envoi…" : "Recevoir mon lien de connexion"}
      </button>
      {state ? (
        <p className={`text-sm ${state.ok ? "text-success" : "text-error"}`}>{state.message}</p>
      ) : null}
    </form>
  );
}
