"use client";
// use-client: boutons d'action et retour du serveur.

// Fiche apporteur : le bloc « Avenant 2.8 » (état, dates, preuve, lien PDF). Les règles
// (éligibilité, J+14, une seule relance, transition accepte → enregistre) sont refaites côté
// serveur ; ce composant ne fait que proposer les boutons.

import { useState, useTransition } from "react";

import {
  enregistrerAcceptationAvenantAction,
  proposerAvenantAction,
  relancerAvenantAction,
  retirerPropositionAvenantAction,
} from "@/features/apporteurs-reseau/avenant/console-actions";

export interface LigneAvenantAffichee {
  statut: "propose" | "accepte" | "enregistre" | "decline" | "retire";
  proposeLe: string;
  relanceLe: string | null;
  accepteLe: string | null;
  enregistreLe: string | null;
  aPreuve: boolean;
  pdfHref: string | null;
}

const LIBELLE_STATUT: Record<LigneAvenantAffichee["statut"], string> = {
  propose: "Proposé",
  accepte: "Accepté par l'apporteur",
  enregistre: "Enregistré",
  decline: "Refusé par l'apporteur",
  retire: "Retiré",
};

const ACTIFS = new Set(["propose", "accepte", "enregistre"]);

export function BlocAvenant({
  apporteurId,
  eligibilite,
  versionSignee,
  ligne,
  relancePossible,
  enregistrable,
  peutVoirPdf = true,
}: {
  apporteurId: string;
  eligibilite: boolean;
  versionSignee: string | null;
  ligne: LigneAvenantAffichee | null;
  relancePossible: boolean;
  enregistrable: boolean;
  /** Faux pour un rôle que la route du PDF refuserait (droit « contresigner ») : lien masqué. */
  peutVoirPdf?: boolean;
}) {
  const [retour, setRetour] = useState<{ ok: boolean; message: string } | null>(null);
  const [enCours, demarrer] = useTransition();

  const agir = (fn: () => Promise<{ ok: boolean; message: string }>) =>
    demarrer(async () => setRetour(await fn()));

  const proposable = eligibilite && (!ligne || !ACTIFS.has(ligne.statut));

  return (
    <div
      id="avenant"
      className="flex flex-col gap-[var(--space-admin-2)] text-[length:var(--text-admin-sm)]"
    >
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

      {ligne ? (
        <>
          <p>
            État : <strong>{LIBELLE_STATUT[ligne.statut]}</strong>
          </p>
          <p>Proposé le {ligne.proposeLe}</p>
          {ligne.relanceLe ? <p>Relancé le {ligne.relanceLe}</p> : null}
          {ligne.accepteLe ? <p>Accepté le {ligne.accepteLe}</p> : null}
          {ligne.enregistreLe ? <p>Date d&apos;effet : {ligne.enregistreLe}</p> : null}
          {ligne.aPreuve ? <p>Preuve d&apos;acceptation enregistrée.</p> : null}
        </>
      ) : versionSignee ? (
        <p>Contrat signé en version {versionSignee}. Aucun avenant proposé.</p>
      ) : (
        <p>Aucun avenant proposé.</p>
      )}

      {proposable ? (
        <div>
          <button
            type="button"
            className="admin-button-secondary"
            disabled={enCours}
            onClick={() => agir(() => proposerAvenantAction({ apporteurId }))}
          >
            Proposer l&apos;avenant 2.8
          </button>
          {versionSignee ? (
            <p className="mt-1 text-[color:var(--color-admin-fg-muted)]">
              Version signée {versionSignee} → 2.8. L&apos;e-mail « avenant proposé » partira.
            </p>
          ) : null}
        </div>
      ) : null}

      {ligne?.statut === "propose" ? (
        relancePossible ? (
          <div>
            <button
              type="button"
              className="admin-button-secondary"
              disabled={enCours}
              onClick={() => agir(() => relancerAvenantAction({ apporteurId }))}
            >
              Relancer
            </button>
            <p className="mt-1 text-[color:var(--color-admin-fg-muted)]">
              Une seule relance possible, à J+14 après la proposition.
            </p>
          </div>
        ) : (
          <p className="text-[color:var(--color-admin-fg-muted)]">
            Relance possible à J+14 après la proposition, une seule fois.
          </p>
        )
      ) : null}

      {ligne?.statut === "propose" ? (
        <div>
          <button
            type="button"
            className="admin-button-secondary"
            disabled={enCours}
            onClick={() => agir(() => retirerPropositionAvenantAction({ apporteurId }))}
          >
            Retirer la proposition
          </button>
          <p className="mt-1 text-[color:var(--color-admin-fg-muted)]">
            La ligne est gardée ; vous pourrez proposer de nouveau (nouvel e-mail).
          </p>
        </div>
      ) : null}

      {enregistrable ? (
        <div>
          <button
            type="button"
            className="admin-button-secondary"
            disabled={enCours}
            onClick={() => agir(() => enregistrerAcceptationAvenantAction({ apporteurId }))}
          >
            Enregistrer l&apos;acceptation
          </button>
          <p className="mt-1 text-[color:var(--color-admin-fg-muted)]">
            Fixe la date d&apos;effet à aujourd&apos;hui et envoie « acceptation enregistrée ».
          </p>
        </div>
      ) : null}

      {ligne?.statut === "enregistre" && ligne.pdfHref ? (
        peutVoirPdf ? (
          <a
            className="admin-button-secondary"
            href={ligne.pdfHref}
            target="_blank"
            rel="noreferrer"
          >
            Avenant 2.8 (PDF)
          </a>
        ) : (
          <p className="text-[color:var(--color-admin-fg-muted)]">
            PDF de l&apos;avenant : réservé à l&apos;administration.
          </p>
        )
      ) : null}

      {!proposable && !ligne ? (
        <p className="text-[color:var(--color-admin-fg-muted)]">
          Non éligible : actif, contresigné, en version antérieure à 2.8, non résilié, hors dossier
          d&apos;essai.
        </p>
      ) : null}
    </div>
  );
}
