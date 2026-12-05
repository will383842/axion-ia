"use client";
// use-client: affiche le retour de l'action (useActionState). Aucun avis n'est supprimé : mise à l'écart.

import { useActionState } from "react";
import {
  neutraliserAvisPersonneAction,
  type EtatNeutralisationAvis,
} from "@/server/reviews/rgpd-actions";
import { MOTIFS_EFFACEMENT_AVIS, type MotifEffacementAvis } from "@/lib/reviews/motifs-effacement";
import { CONFIRMATION_EFFACEMENT_AVIS } from "@/lib/rgpd-avis";

const LIBELLES: Record<MotifEffacementAvis, string> = {
  demande_de_la_personne: "La personne le demande",
  retrait_du_consentement: "La personne retire son accord",
  avis_depose_par_erreur: "Avis déposé par erreur",
  autre: "Autre raison",
};

async function envoyer(
  _precedent: EtatNeutralisationAvis | undefined,
  fd: FormData,
): Promise<EtatNeutralisationAvis> {
  return neutraliserAvisPersonneAction({
    email: String(fd.get("email") ?? ""),
    confirmation: String(fd.get("confirmation") ?? "") as never,
    motif: String(fd.get("motif") ?? "autre") as MotifEffacementAvis,
  });
}

export function FormEffacement(): React.ReactElement {
  const [etat, action, enCours] = useActionState(envoyer, undefined);
  return (
    <form action={action} className="space-y-3">
      <label className="block text-sm">
        Adresse e-mail de la personne
        <input
          type="email"
          name="email"
          required
          autoComplete="off"
          className="admin-input mt-1 w-full"
        />
      </label>
      <label className="block text-sm">
        Raison
        <select
          name="motif"
          className="admin-input mt-1 w-full"
          defaultValue="demande_de_la_personne"
        >
          {MOTIFS_EFFACEMENT_AVIS.map((m) => (
            <option key={m} value={m}>
              {LIBELLES[m]}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm">
        Pour confirmer, écrivez exactement : <strong>{CONFIRMATION_EFFACEMENT_AVIS}</strong>
        <input
          type="text"
          name="confirmation"
          required
          autoComplete="off"
          className="admin-input mt-1 w-full"
        />
      </label>
      <button type="submit" className="admin-button" disabled={enCours}>
        {enCours ? "En cours…" : "Mettre ces avis à l'écart"}
      </button>
      {etat?.ok === false ? (
        <p role="alert" className="admin-alert admin-alert-error">
          {etat.error}
        </p>
      ) : null}
      {etat?.ok ? (
        <p role="status" className="admin-alert admin-alert-success">
          Terminé. Avis clients mis à l&apos;écart : {etat.bilan.avisClientsNeutralises}. Avis
          collaborateurs : {etat.bilan.avisCollaborateursNeutralises}. Demandes vidées :{" "}
          {etat.bilan.invitationsVidees}. Dont retirés du site : {etat.bilan.avisPublieMasques}.
          {etat.bilan.avisClientsNeutralises +
            etat.bilan.avisCollaborateursNeutralises +
            etat.bilan.invitationsVidees ===
          0
            ? " Aucun avis ni aucune demande ne correspond à cette adresse."
            : ""}
        </p>
      ) : null}
    </form>
  );
}
