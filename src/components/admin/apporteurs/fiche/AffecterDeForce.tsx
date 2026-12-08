"use client";
// use-client: formulaire à état local (réponse de l'action, envoi en cours, message de retour).

// [E10b] « Attribuer cette entreprise à un collaborateur » : l'écran de Will (super_admin seulement ;
// la page ne l'affiche pas aux autres rôles, et l'action refuse de toute façon). Aucune case de
// confirmation : si un autre collaborateur suit déjà l'entreprise, le refus s'affiche tel quel.

import { useActionState } from "react";

import { affecterDeForceAction } from "@/features/apporteurs-reseau/actions-affectation-forcee";
import type { EtatAction } from "@/features/apporteurs-reseau/actions-presentations";

export interface CollaborateurChoix {
  id: string;
  libelle: string;
}

export function AffecterDeForce({
  collaborateurs,
  collaborateurId,
  siret,
  demandeId,
  evenementId,
  personneNom,
  personneEmail,
  titre = "Attribuer cette entreprise à un collaborateur",
}: {
  collaborateurs: CollaborateurChoix[];
  /** Pré-choisi, modifiable. */
  collaborateurId?: string;
  siret?: string;
  /** Si le geste part d'une demande : la personne est lue dans la demande, les deux champs disparaissent. */
  demandeId?: string;
  evenementId?: string;
  personneNom?: string;
  personneEmail?: string;
  titre?: string;
}) {
  const [etat, envoyer, enCours] = useActionState(
    (prec: EtatAction, fd: FormData) => affecterDeForceAction(prec, fd),
    { etat: "initial" } as EtatAction,
  );
  return (
    <details className="mt-[var(--space-admin-2)] text-[length:var(--text-admin-sm)]">
      <summary className="admin-button-secondary cursor-pointer">{titre}</summary>
      <form
        action={envoyer}
        className="mt-[var(--space-admin-2)] grid max-w-xl gap-[var(--space-admin-2)]"
      >
        {demandeId ? <input type="hidden" name="demandeId" value={demandeId} /> : null}
        {evenementId ? <input type="hidden" name="evenementId" value={evenementId} /> : null}
        <label className="flex flex-col gap-1">
          Collaborateur
          <select
            name="apporteurId"
            required
            defaultValue={collaborateurId ?? ""}
            className="admin-input"
          >
            <option value="" disabled>
              Choisir un collaborateur
            </option>
            {collaborateurs.map((c) => (
              <option key={c.id} value={c.id}>
                {c.libelle}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          SIRET
          <input
            name="siret"
            required
            inputMode="numeric"
            maxLength={20}
            defaultValue={siret ?? ""}
            className="admin-input"
          />
        </label>
        {demandeId ? null : (
          <>
            <label className="flex flex-col gap-1">
              Personne jointe (nom)
              <input
                name="personneNom"
                required
                maxLength={200}
                defaultValue={personneNom ?? ""}
                className="admin-input"
              />
            </label>
            <label className="flex flex-col gap-1">
              Son e-mail
              <input
                name="personneEmail"
                type="email"
                required
                maxLength={254}
                defaultValue={personneEmail ?? ""}
                className="admin-input"
              />
            </label>
          </>
        )}
        <label className="flex flex-col gap-1">
          Motif (obligatoire)
          <textarea
            name="motif"
            required
            minLength={15}
            rows={3}
            maxLength={2000}
            className="admin-input"
          />
          <span className="text-[color:var(--color-admin-fg-muted)]">
            Ne notez ici ni nom, ni téléphone, ni adresse.
          </span>
        </label>
        <div>
          <button type="submit" disabled={enCours} className="admin-button-cta min-h-11">
            Attribuer
          </button>
        </div>
        {etat.etat === "ok" ? <p role="status">{etat.message}</p> : null}
        {etat.etat === "erreur" ? (
          <p role="alert" className="rounded border p-[var(--space-admin-2)]">
            {etat.message}
          </p>
        ) : null}
      </form>
    </details>
  );
}
