"use client";
// use-client: useActionState pour les deux formulaires du compte déjà protégé.

import { useActionState, useEffect, useRef } from "react";
import {
  changerTelephone2FAAction,
  regenererCodesSecoursAction,
  type SecondFacteurState,
} from "@/features/admin-auth/actions";
import { CodesSecours } from "./CodesSecours";

const initial: SecondFacteurState = { ok: false, error: "" };

function Champs({
  prefixe,
  erreur,
  pending,
}: {
  prefixe: string;
  erreur: string;
  pending: boolean;
}) {
  return (
    <>
      <div className="admin-field">
        <label htmlFor={`${prefixe}-password`} className="admin-label">
          Mot de passe
        </label>
        <input
          id={`${prefixe}-password`}
          name="password"
          type="password"
          required
          minLength={8}
          autoComplete="current-password"
          className="admin-input"
          disabled={pending}
        />
      </div>
      <div className="admin-field">
        <label htmlFor={`${prefixe}-code`} className="admin-label">
          Code de votre application, ou un code de secours
        </label>
        <input
          id={`${prefixe}-code`}
          name="code"
          type="text"
          required
          autoComplete="off"
          maxLength={24}
          className="admin-input admin-input-totp"
          aria-describedby={erreur ? `${prefixe}-erreur` : undefined}
          disabled={pending}
        />
      </div>
    </>
  );
}

function Erreur({ id, message }: { id: string; message: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (message) ref.current?.focus();
  }, [message]);
  return (
    <p
      id={id}
      ref={ref}
      tabIndex={-1}
      role="alert"
      aria-live="assertive"
      className="admin-alert admin-alert-error"
      hidden={!message}
    >
      {message}
    </p>
  );
}

export function ChangerTelephoneForm() {
  const [state, action, pending] = useActionState(changerTelephone2FAAction, initial);
  const erreur = !state?.ok && state?.error ? state.error : "";
  return (
    <form action={action} className="admin-form">
      <Champs prefixe="tel" erreur={erreur} pending={pending} />
      <Erreur id="tel-erreur" message={erreur} />
      <button type="submit" className="admin-button admin-button-block" disabled={pending}>
        {pending ? "Vérification…" : "Changer de téléphone"}
      </button>
    </form>
  );
}

export function RegenererCodesForm() {
  const [state, action, pending] = useActionState(regenererCodesSecoursAction, initial);
  const erreur = !state.ok && state.error ? state.error : "";
  return (
    <>
      <form action={action} className="admin-form">
        <Champs prefixe="regen" erreur={erreur} pending={pending} />
        <Erreur id="regen-erreur" message={erreur} />
        <button type="submit" className="admin-button admin-button-block" disabled={pending}>
          {pending ? "Vérification…" : "Régénérer mes codes"}
        </button>
      </form>
      {state.ok && state.codes ? <CodesSecours codes={state.codes} /> : null}
    </>
  );
}
