"use client";
// use-client: aperçu des éligibles puis double confirmation explicite.

// « Proposer à tous les éligibles » (liste « Actifs ») : d'abord un APERÇU (liste + nombre),
// puis une DOUBLE confirmation. Aucun envoi en un clic : le bouton final reste désactivé tant
// que les deux cases ne sont pas cochées, et l'action re-évalue l'éligibilité côté serveur.

import { useState, useTransition } from "react";

import {
  apercuTousEligiblesAction,
  proposerAvenantATousAction,
} from "@/features/apporteurs-reseau/avenant/console-actions";

export function ProposerAvenantATous() {
  const [eligibles, setEligibles] = useState<Array<{
    id: string;
    nom: string;
    versionSignee: string;
  }> | null>(null);
  const [confirmeListe, setConfirmeListe] = useState(false);
  const [confirmeEnvoi, setConfirmeEnvoi] = useState(false);
  const [retour, setRetour] = useState<{ ok: boolean; message: string } | null>(null);
  const [enCours, demarrer] = useTransition();

  const apercu = () =>
    demarrer(async () => {
      const r = await apercuTousEligiblesAction();
      if (r.ok) setEligibles(r.eligibles);
      else setRetour({ ok: false, message: r.message });
    });

  return (
    <div className="flex flex-col gap-[var(--space-admin-2)] text-[length:var(--text-admin-sm)]">
      {retour ? (
        <p
          role={retour.ok ? "status" : "alert"}
          className={
            retour.ok
              ? "text-[color:var(--color-admin-success)]"
              : "text-[color:var(--color-admin-destructive)]"
          }
        >
          {retour.message}
        </p>
      ) : null}

      {eligibles === null ? (
        <div>
          <button
            type="button"
            className="admin-button-secondary"
            disabled={enCours}
            onClick={apercu}
          >
            Aperçu des éligibles à l&apos;avenant 2.8
          </button>
        </div>
      ) : eligibles.length === 0 ? (
        <p className="text-[color:var(--color-admin-fg-muted)]">
          Aucun apporteur éligible pour l&apos;instant.
        </p>
      ) : (
        <>
          <p>
            <strong>{eligibles.length}</strong> apporteur(s) éligible(s) :
          </p>
          <ul className="max-h-64 overflow-auto rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] p-[var(--space-admin-2)]">
            {eligibles.map((e) => (
              <li key={e.id}>
                {e.nom} — version {e.versionSignee || "inconnue"}
              </li>
            ))}
          </ul>
          <form
            className="flex flex-col gap-[var(--space-admin-2)]"
            onSubmit={(ev) => {
              ev.preventDefault();
              demarrer(async () => {
                const r = await proposerAvenantATousAction();
                setRetour(
                  r.ok ? { ok: true, message: r.message } : { ok: false, message: r.message },
                );
              });
            }}
          >
            <label className="flex items-center gap-[var(--space-admin-2)]">
              <input
                type="checkbox"
                checked={confirmeListe}
                onChange={(e) => setConfirmeListe(e.target.checked)}
              />
              J&apos;ai relu la liste des {eligibles.length} apporteur(s) ci-dessus.
            </label>
            <label className="flex items-center gap-[var(--space-admin-2)]">
              <input
                type="checkbox"
                checked={confirmeEnvoi}
                onChange={(e) => setConfirmeEnvoi(e.target.checked)}
              />
              Je comprends qu&apos;un e-mail « avenant proposé » partira à chacun.
            </label>
            <div>
              <button
                type="submit"
                className="admin-button-danger"
                disabled={enCours || !confirmeListe || !confirmeEnvoi}
              >
                Proposer l&apos;avenant à tous
              </button>
            </div>
          </form>
        </>
      )}
    </div>
  );
}
