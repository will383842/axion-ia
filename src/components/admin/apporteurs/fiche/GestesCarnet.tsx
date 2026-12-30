"use client";
// use-client: useActionState — la copie s'offre au téléchargement, le refus s'affiche sur place.

import { useActionState } from "react";

import { AdminSubmitButton } from "@/components/admin/ui/AdminSubmitButton";
import {
  effacerCarnetApporteurAction,
  relancerEnvoiCarnetAction,
  remettreCopieCarnetAction,
  type EtatCarnetAction,
} from "@/features/apporteurs-reseau/actions-carnet-console";

function Reponse({ etat }: { etat: EtatCarnetAction }) {
  if (!etat) return null;
  return (
    <p
      role={etat.ok ? "status" : "alert"}
      className={`admin-alert ${etat.ok ? "admin-alert-success" : "admin-alert-error"}`}
    >
      {etat.message}
    </p>
  );
}

export function GestesCarnetTermine({ apporteurId }: { apporteurId: string }) {
  const [copie, remettre] = useActionState(remettreCopieCarnetAction, null);
  const [efface, effacer] = useActionState(effacerCarnetApporteurAction, null);
  return (
    <div className="flex flex-col items-start gap-[var(--space-admin-3)]">
      {efface?.ok ? null : (
        <form action={remettre}>
          <input type="hidden" name="apporteurId" value={apporteurId} />
          <AdminSubmitButton>Remettre une copie</AdminSubmitButton>
        </form>
      )}
      <Reponse etat={copie} />
      {copie?.ok && copie.csv ? (
        <a
          href={`data:text/csv;charset=utf-8,${encodeURIComponent(copie.csv)}`}
          download="carnet.csv"
          className="admin-button-secondary"
        >
          Télécharger la copie
        </a>
      ) : null}
      {efface?.ok ? null : (
        <form action={effacer} className="flex flex-col items-start gap-[var(--space-admin-2)]">
          <input type="hidden" name="apporteurId" value={apporteurId} />
          <label className="flex items-center gap-[var(--space-admin-2)]">
            <input type="checkbox" name="confirme" value="oui" required />
            <span>Effacer tout son carnet, sans retour possible</span>
          </label>
          <AdminSubmitButton variant="destructive" className="admin-button-danger">
            Effacer son carnet
          </AdminSubmitButton>
        </form>
      )}
      <Reponse etat={efface} />
    </div>
  );
}

export function RelancerEnvoiCarnet({
  apporteurId,
  transmissionId,
}: {
  apporteurId: string;
  transmissionId: string;
}) {
  const [etat, relancer] = useActionState(relancerEnvoiCarnetAction, null);
  return (
    <>
      {etat?.ok ? null : (
        <form action={relancer}>
          <input type="hidden" name="apporteurId" value={apporteurId} />
          <input type="hidden" name="transmissionId" value={transmissionId} />
          <AdminSubmitButton>Relancer l&apos;envoi</AdminSubmitButton>
        </form>
      )}
      <Reponse etat={etat} />
    </>
  );
}
