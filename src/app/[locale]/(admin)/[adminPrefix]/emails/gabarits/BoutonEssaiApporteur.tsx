"use client";
// use-client: useActionState pour afficher le refus ou la mise en file.

import { useActionState } from "react";

import {
  envoyerEssaisApporteurAction,
  type EtatEssaiApporteur,
} from "@/server/email/essai-apporteur-actions";

const INITIAL: EtatEssaiApporteur = { ok: true, message: "" };

/** « M'envoyer les cinq e-mails d'essai » : aucun champ d'adresse, une case de confirmation. */
export function BoutonEssaiApporteur() {
  const [etat, formAction, enCours] = useActionState(envoyerEssaisApporteurAction, INITIAL);
  return (
    <form action={formAction} className="space-y-3">
      <label className="text-fg-soft flex items-start gap-2 text-sm">
        <input type="checkbox" name="confirme" value="oui" required className="mt-1" />
        <span>Je confirme : envoyer ces cinq e-mails à l&apos;adresse d&apos;essai.</span>
      </label>
      <button type="submit" className="admin-button" disabled={enCours}>
        M&apos;envoyer les cinq e-mails d&apos;essai
      </button>
      {!etat.ok ? (
        <p role="alert" className="text-destructive text-sm">
          {etat.error}
        </p>
      ) : etat.message ? (
        <p role="status" className="text-fg-soft text-sm">
          {etat.message}
        </p>
      ) : null}
    </form>
  );
}
