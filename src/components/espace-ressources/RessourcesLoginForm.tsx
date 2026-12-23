"use client";
// use-client: formulaire de connexion passwordless espace ressources (useActionState).

import { useActionState } from "react";
import {
  sendRessourcesMagicLinkAction,
  type RessourcesAuthState,
} from "@/server/actions/ressources/auth.actions";

/**
 * `v2027` : habillage de la maquette (carte, champ, bouton, message) ; `avant` (message d'état) et `apres`
 * (ligne d'aide) sont posés dans la carte. Même action, mêmes champs. Sans `v2027` : le formulaire actuel.
 */
export function RessourcesLoginForm({
  v2027 = false,
  avant = null,
  apres = null,
}: {
  v2027?: boolean;
  avant?: React.ReactNode;
  apres?: React.ReactNode;
} = {}): React.ReactElement {
  const [state, formAction, pending] = useActionState<RessourcesAuthState | undefined, FormData>(
    sendRessourcesMagicLinkAction,
    undefined,
  );

  if (v2027) {
    return (
      <form action={formAction} className="card">
        {avant}
        <div className="ch" style={avant ? undefined : { marginTop: 0 }}>
          <label htmlFor="email">Votre adresse e-mail</label>
          <input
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
        {state ? (
          <p role={state.ok ? "status" : "alert"} className={`msg ${state.ok ? "ok" : "err"}`}>
            {state.message}
          </p>
        ) : null}
        {apres}
      </form>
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
