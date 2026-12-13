"use client";
// use-client: formulaire avec retour sans recharger (outil de test, super administrateur, interrupteur allumé).

import { useActionState } from "react";

import { creerCommissionTestAction } from "@/features/apporteurs-reseau/actions-commission-test";
import type { EtatActionCommission } from "@/features/apporteurs-reseau/actions-commissions";

const INITIAL: EtatActionCommission = { etat: "initial" };

export function BlocCommissionTest({
  apporteurs,
}: {
  apporteurs: ReadonlyArray<{ id: string; libelle: string }>;
}) {
  const [etat, action, enCours] = useActionState(creerCommissionTestAction, INITIAL);
  return (
    <section
      aria-labelledby="commission-test-titre"
      className="admin-alert flex flex-col gap-[var(--space-admin-2)]"
    >
      <h2 id="commission-test-titre" className="font-semibold">
        Commission de test 1 €
      </h2>
      <p className="text-[length:var(--text-admin-sm)]">
        Crée UNE commission de 1,00 € HT pour un apporteur signé, afin d&apos;essayer le circuit
        complet d&apos;Axion-IA.com : autofacture, alerte Telegram, bouton « Payé », relevé. Une
        seule par apporteur. Le virement de 1 € reste à faire à la main.
      </p>
      {apporteurs.length === 0 ? (
        <p className="text-[color:var(--color-admin-fg-muted)]">Aucun apporteur signé.</p>
      ) : (
        <form action={action} className="flex flex-wrap items-center gap-[var(--space-admin-2)]">
          <select
            name="apporteurId"
            required
            defaultValue=""
            className="admin-input"
            aria-label="Apporteur signé"
          >
            <option value="" disabled>
              Apporteur signé…
            </option>
            {apporteurs.map((a) => (
              <option key={a.id} value={a.id}>
                {a.libelle}
              </option>
            ))}
          </select>
          <label className="inline-flex items-center gap-[var(--space-admin-2)] text-[length:var(--text-admin-sm)]">
            <input type="checkbox" name="confirmer" value="oui" required />
            Je confirme : créer 1,00 € HT de test
          </label>
          <button type="submit" className="admin-button" disabled={enCours}>
            {enCours ? "…" : "Créer la commission de test 1 €"}
          </button>
          {etat.etat !== "initial" ? (
            <span
              role={etat.etat === "ok" ? "status" : "alert"}
              className={
                etat.etat === "ok"
                  ? "text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-success)]"
                  : "text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-destructive)]"
              }
            >
              {etat.message}
            </span>
          ) : null}
        </form>
      )}
    </section>
  );
}
