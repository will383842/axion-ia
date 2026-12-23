"use client";
// use-client: affiche le retour de l'action (useActionState). Aucun avis n'est supprimé : mise à l'écart.

import { libelleAuteur } from "@/lib/reviews/auteur";
import { useActionState, useState } from "react";
import {
  apercuAvisPersonneAction,
  neutraliserAvisPersonneAction,
  type EtatApercuAvis,
  type EtatNeutralisationAvis,
} from "@/server/reviews/rgpd-actions";
import {
  CONFIRMATION_EFFACEMENT_AVIS,
  MOTIFS_EFFACEMENT_AVIS,
  type MotifEffacementAvis,
} from "@/lib/reviews/motifs-effacement";

const LIBELLES: Record<MotifEffacementAvis, string> = {
  demande_de_la_personne: "La personne le demande",
  retrait_du_consentement: "La personne retire son accord",
  avis_depose_par_erreur: "Avis déposé par erreur",
  autre: "Autre raison",
};

type Apercu = Extract<EtatApercuAvis, { ok: true }>;

async function chercher(
  _precedent: EtatApercuAvis | undefined,
  fd: FormData,
): Promise<EtatApercuAvis> {
  return apercuAvisPersonneAction({ email: String(fd.get("email") ?? "") });
}

export function FormEffacement(): React.ReactElement {
  // L'adresse reste en mémoire de la page : jamais dans l'URL, jamais au journal.
  const [email, setEmail] = useState("");
  const [apercu, lancer, recherche] = useActionState(chercher, undefined);
  const ok: Apercu | null = apercu?.ok ? apercu : null;
  const total = ok ? ok.invitationIds.length + ok.clientIds.length + ok.collaborateurIds.length : 0;
  return (
    <div className="space-y-4">
      <form action={lancer} className="space-y-3">
        <label className="block text-sm">
          Adresse e-mail de la personne
          <input
            type="email"
            name="email"
            required
            autoComplete="off"
            className="admin-input mt-1"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <button type="submit" className="admin-button" disabled={recherche}>
          {recherche ? "Recherche…" : "Voir ce qui serait mis à l'écart"}
        </button>
        <p className="text-xs">Cette étape ne modifie rien.</p>
      </form>
      {apercu?.ok === false ? (
        <p role="alert" className="admin-alert admin-alert-error">
          {apercu.error}
        </p>
      ) : null}
      {ok ? (
        <Confirmation
          key={`${ok.lignes.length}-${total}`}
          email={email}
          apercu={ok}
          total={total}
        />
      ) : null}
    </div>
  );
}

function Confirmation({
  email,
  apercu,
  total,
}: {
  email: string;
  apercu: Apercu;
  total: number;
}): React.ReactElement {
  const [etat, action, enCours] = useActionState(
    async (_p: EtatNeutralisationAvis | undefined, fd: FormData): Promise<EtatNeutralisationAvis> =>
      neutraliserAvisPersonneAction({
        email,
        invitationIds: apercu.invitationIds,
        clientIds: apercu.clientIds,
        collaborateurIds: apercu.collaborateurIds,
        confirmation: String(fd.get("confirmation") ?? "") as never,
        motif: String(fd.get("motif") ?? "autre") as MotifEffacementAvis,
      }),
    undefined,
  );
  return (
    <form action={action} className="space-y-3">
      <div role="status" className="text-sm">
        <p>
          <strong>À mettre à l&apos;écart :</strong> {apercu.clientIds.length} avis client,{" "}
          {apercu.collaborateurIds.length} avis collaborateur, {apercu.invitationIds.length}{" "}
          demande(s) d&apos;avis.
        </p>
        {apercu.lignes.length > 0 ? (
          <ul className="my-2 list-disc pl-5">
            {apercu.lignes.map((l) => (
              <li key={l.id}>
                {l.nature === "avis_client" ? "Avis client" : "Avis collaborateur"} ·{" "}
                {libelleAuteur(l.prenom, l.initiale)} · {l.date}
                {l.publie ? " · publié (sera retiré du site)" : ""}
              </li>
            ))}
          </ul>
        ) : null}
        {apercu.avertissements.map((a) => (
          <p key={a} className="admin-alert admin-alert-error">
            {a}
          </p>
        ))}
        {total === 0 ? (
          <p>Aucun avis ni aucune demande ne correspond à cette adresse. Rien à faire.</p>
        ) : (
          <p>Vérifiez que ce sont bien les avis de la bonne personne avant de confirmer.</p>
        )}
      </div>
      {total > 0 ? (
        <>
          <label className="block text-sm">
            Raison
            <select name="motif" className="admin-input mt-1" defaultValue="demande_de_la_personne">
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
              className="admin-input mt-1"
            />
          </label>
          <button type="submit" className="admin-button" disabled={enCours}>
            {enCours ? "En cours…" : "Mettre ces avis à l'écart"}
          </button>
        </>
      ) : null}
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
        </p>
      ) : null}
    </form>
  );
}
