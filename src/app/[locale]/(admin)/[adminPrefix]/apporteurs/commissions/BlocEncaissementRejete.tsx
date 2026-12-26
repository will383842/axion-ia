"use client";
// use-client: confirmation et retour du geste sans recharger la page.

import { useActionState } from "react";

import type { EtatActionCommission } from "@/features/apporteurs-reseau/actions-commissions";

import { rejeterEncaissementAction } from "./encaissement-rejete-action";

const INITIAL: EtatActionCommission = { etat: "initial" };

export interface LigneEncaissement {
  paymentId: string;
  libelle: string;
}

export function BlocEncaissementRejete({
  encaissements,
}: {
  encaissements: readonly LigneEncaissement[];
}) {
  const [etat, action, enCours] = useActionState(rejeterEncaissementAction, INITIAL);
  return (
    <details className="flex flex-col gap-[var(--space-admin-2)]">
      <summary className="cursor-pointer font-semibold">
        Encaissement rejeté (chèque impayé, virement annulé)
      </summary>
      <p className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
        L&apos;encaissement passe en échec, la facture client est rouverte et les commissions non
        versées de la commande sont suspendues. Rien n&apos;est supprimé, aucun e-mail ne part.
      </p>
      {encaissements.length === 0 ? (
        <p>Aucun encaissement sur une commande à commission.</p>
      ) : (
        <form action={action} className="flex flex-col gap-[var(--space-admin-2)]">
          <select
            name="paymentId"
            required
            defaultValue=""
            className="admin-input"
            aria-label="Encaissement rejeté par la banque"
          >
            <option value="" disabled>
              Choisir l&apos;encaissement…
            </option>
            {encaissements.map((e) => (
              <option key={e.paymentId} value={e.paymentId}>
                {e.libelle}
              </option>
            ))}
          </select>
          <input
            name="motif"
            required
            minLength={10}
            maxLength={200}
            className="admin-input"
            aria-label="Motif du rejet"
            placeholder="Motif (avis de la banque, date)"
          />
          <label className="flex items-center gap-[var(--space-admin-2)]">
            <input type="checkbox" name="confirmer" value="oui" required />
            La banque a bien rejeté ce paiement
          </label>
          <button type="submit" className="admin-button" disabled={enCours}>
            Rouvrir la facture
          </button>
        </form>
      )}
      {etat.etat === "initial" ? null : (
        <p role={etat.etat === "ok" ? "status" : "alert"}>{etat.message}</p>
      )}
    </details>
  );
}
