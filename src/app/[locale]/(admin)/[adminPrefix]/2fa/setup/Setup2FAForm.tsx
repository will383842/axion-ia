"use client";
// use-client: formulaire du mot de passe et du code ; son état vient de ZoneActivation.

import { useEffect, useRef } from "react";
import { MSG_MOT_DE_PASSE_INCORRECT } from "@/features/admin-auth/messages-identite";
import { useActivation } from "./ZoneActivation";

export function Setup2FAForm() {
  const { state, formAction, pending } = useActivation();
  const erreurRef = useRef<HTMLParagraphElement>(null);
  // Le focus va sur le message d'erreur, pour qu'un lecteur d'écran le lise.
  useEffect(() => {
    if (!state.ok && state.error) erreurRef.current?.focus();
  }, [state]);
  const motDePasseFaux = !state.ok && state.error === MSG_MOT_DE_PASSE_INCORRECT;
  return (
    <form action={formAction} className="admin-form">
      <div className="admin-field">
        <label htmlFor="password" className="admin-label">
          Votre mot de passe actuel
        </label>
        <input
          id="password"
          name="password"
          type="password"
          required
          autoComplete="current-password"
          className="admin-input"
          aria-invalid={motDePasseFaux ? true : undefined}
          aria-describedby={motDePasseFaux ? "code-erreur" : undefined}
          disabled={pending}
        />
      </div>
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
      {!state.ok && state.error ? (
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
      <button type="submit" disabled={pending} className="admin-button admin-button-block">
        {pending ? "Vérification…" : "Activer 2FA"}
      </button>
    </form>
  );
}
