"use client";
// use-client: bouton « Établir un relevé rectificatif » avec retour sans recharger.

import { useActionState } from "react";

import {
  etablirRectificatifAction,
  type EtatActionRectificatif,
} from "@/features/apporteurs-reseau/releve-mensuel/actions-rectificatif";

const INITIAL: EtatActionRectificatif = { etat: "initial" };

export function BoutonRectificatif({ id }: { id: string }) {
  const [etat, action, enCours] = useActionState(etablirRectificatifAction, INITIAL);
  return (
    <form action={action} className="flex flex-col gap-1">
      <input type="hidden" name="id" value={id} />
      <label className="flex items-start gap-1 text-[length:var(--text-admin-sm)]">
        <input type="checkbox" name="confirmer" value="oui" required />
        Je confirme : un nouveau relevé corrigé est préparé (rien n&apos;est envoyé).
      </label>
      <button type="submit" className="admin-button" disabled={enCours}>
        Établir un relevé rectificatif
      </button>
      {etat.etat === "initial" ? null : (
        <span
          role={etat.etat === "ok" ? "status" : "alert"}
          className={
            etat.etat === "ok"
              ? "text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-success)]"
              : "text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-destructive)]"
          }
        >
          {etat.message}
          {etat.etat === "ok" && etat.pdfHref ? (
            <>
              {" "}
              <a href={etat.pdfHref} target="_blank" rel="noreferrer" className="underline">
                Ouvrir le PDF
              </a>
            </>
          ) : null}
        </span>
      )}
    </form>
  );
}
