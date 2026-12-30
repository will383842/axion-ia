"use client";
// use-client: formulaire de prise en charge par la Société, avec retour sans recharger.

// « Prise en charge par Axion-IA.com » (contrat 2.8, art. 3.5) : réservée aux administrateurs.
// 60 jours dans les mêmes bornes qu'un apporteur ; la Société et ses préposés comptent pour un
// seul occupant. Jamais d'identité d'occupant dans les messages.

import { useActionState, useState } from "react";

import { prendreEnChargeAction } from "@/features/apporteurs-reseau/actions-prise-en-charge-societe";
import type { EtatAction } from "@/features/apporteurs-reseau/actions-presentations";

import { useAnnonceDuResultat } from "./ConfirmationReponse";

const INITIAL: EtatAction = { etat: "initial" };

export function PriseEnChargeSociete({
  ouvertDEmblee = false,
}: {
  /** Nouveau dessin : le formulaire est déjà dans un tiroir qu'on vient d'ouvrir. */
  ouvertDEmblee?: boolean;
} = {}) {
  const [etat, prendre, enCours] = useActionState(prendreEnChargeAction, INITIAL);
  const [ouvert, setOuvert] = useState(ouvertDEmblee);
  const annonce = useAnnonceDuResultat(etat);

  if (etat.etat === "ok") {
    if (annonce) return null;
    return (
      <p
        role="status"
        className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-success)]"
      >
        {etat.message}
      </p>
    );
  }

  return (
    <form
      action={prendre}
      className="flex flex-col gap-[var(--space-admin-2)] text-[length:var(--text-admin-sm)]"
    >
      {ouvert ? (
        <>
          <div className="flex flex-wrap gap-[var(--space-admin-2)]">
            <label className="flex flex-col gap-1">
              SIREN (9 chiffres)
              <input
                name="siren"
                required
                inputMode="numeric"
                autoComplete="off"
                className="admin-input"
              />
            </label>
            <label className="flex flex-col gap-1">
              SIRET (facultatif, 14 chiffres)
              <input name="siret" inputMode="numeric" autoComplete="off" className="admin-input" />
            </label>
          </div>
          <label className="flex flex-col gap-1">
            Motif (facultatif)
            <input
              name="motif"
              autoComplete="off"
              aria-describedby="motif-aide"
              className="admin-input"
            />
            <span id="motif-aide" className="text-xs">
              Pas de nom de personne.
            </span>
          </label>
          <div className="flex flex-wrap gap-[var(--space-admin-2)]">
            <button type="submit" className="admin-button" disabled={enCours}>
              Oui, prendre en charge
            </button>
            <button
              type="button"
              className="admin-button-secondary"
              disabled={enCours}
              onClick={() => setOuvert(false)}
            >
              Annuler
            </button>
          </div>
        </>
      ) : (
        <button type="button" className="admin-button-secondary" onClick={() => setOuvert(true)}>
          Prise en charge par Axion-IA.com
        </button>
      )}
      {etat.etat === "erreur" ? (
        <span role="alert" className="text-[color:var(--color-admin-destructive)]">
          {etat.message}
        </span>
      ) : null}
    </form>
  );
}
