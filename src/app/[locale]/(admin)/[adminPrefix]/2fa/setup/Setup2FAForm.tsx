"use client";
// use-client: useActionState hook pour bind setup2FAConfirmAction Server Action au form.

import { useActionState, useEffect, useRef } from "react";
import { setup2FAConfirmAction, type Setup2FAConfirmState } from "@/features/admin-auth/actions";
import { CodesSecours } from "./CodesSecours";

const initialState: Setup2FAConfirmState = { ok: false, error: "" };

export function Setup2FAForm() {
  const [state, formAction, pending] = useActionState(setup2FAConfirmAction, initialState);
  const erreurRef = useRef<HTMLParagraphElement>(null);
  // Le focus va sur le message d'erreur, pour qu'un lecteur d'écran le lise.
  useEffect(() => {
    if (!state.ok && state.error) erreurRef.current?.focus();
  }, [state]);
  return (
    <form action={formAction} className="admin-form">
      <div className="admin-field">
        <label htmlFor="code" className="admin-label">
          Code à 6 chiffres affiché par l&apos;application
        </label>
        <input
          id="code"
          name="code"
          type="text"
          required
          autoComplete="one-time-code"
          inputMode="numeric"
          pattern="\d{6}"
          title="Six chiffres, sans espace."
          maxLength={6}
          className="admin-input admin-input-totp-large"
          aria-describedby={!state.ok && state.error ? "code-erreur" : undefined}
          disabled={pending}
        />
      </div>
      {state.ok ? (
        <>
          <p role="status" aria-live="polite" className="admin-alert admin-alert-success">
            2FA activée avec succès. Vous serez requis(e) à chaque connexion.
          </p>
          <CodesSecours codes={state.codes} />
        </>
      ) : state.error ? (
        <p
          id="code-erreur"
          ref={erreurRef}
          tabIndex={-1}
          role="alert"
          className="admin-alert admin-alert-error"
        >
          {state.error}
        </p>
      ) : null}
      {/* Cf. LoginForm : `.admin-button` s'ajuste à son contenu depuis la
          refonte UI 2026-08-01, la pleine largeur est ici voulue. Modificateur
          maison et non `w-full`, inopérant face aux classes hors couche. */}
      <button
        type="submit"
        disabled={pending || state.ok}
        className="admin-button admin-button-block"
      >
        {pending ? "Vérification…" : "Activer 2FA"}
      </button>
    </form>
  );
}
