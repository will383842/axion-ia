"use client";
// use-client: boutons d'action et retour du serveur.

// Fiche apporteur : le bloc « Avenant 2.8 » (état, dates, preuve, lien PDF). Les règles
// (éligibilité, J+14, une seule relance, transition accepte → enregistre) sont refaites côté
// serveur ; ce composant ne fait que proposer les boutons.

import { useState, useTransition } from "react";

import { LecteurEmail } from "@/components/admin/ui/LecteurEmail";
import { appelSur } from "@/features/apporteurs-reseau/appel-sur";
import type { ApercuAvenant } from "@/features/apporteurs-reseau/avenant/console";
import {
  apercuAvenantAction,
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
  /** Contrat 2.11 allumé : la version que la ligne met en place (« 2.8 » n° 1, « 2.11 » n° 2, « 2.12 » n° 3). */
  versionCible?: string;
}

const LIBELLE_STATUT: Record<LigneAvenantAffichee["statut"], string> = {
  propose: "Proposé",
  accepte: "Accepté par l'apporteur",
  enregistre: "Enregistré",
  decline: "Refusé par l'apporteur",
  retire: "Retiré",
};

type Geste = "proposer" | "relancer" | "retirer";
type ApercuOk = Extract<ApercuAvenant, { ok: true }>;

const ACTIFS = new Set(["propose", "accepte", "enregistre"]);

export function BlocAvenant({
  apporteurId,
  eligibilite,
  versionSignee,
  ligne,
  relancePossible,
  enregistrable,
  peutVoirPdf = true,
  aProposer,
}: {
  apporteurId: string;
  eligibilite: boolean;
  versionSignee: string | null;
  ligne: LigneAvenantAffichee | null;
  relancePossible: boolean;
  enregistrable: boolean;
  /** Faux pour un rôle que la route du PDF refuserait (droit « contresigner ») : lien masqué. */
  peutVoirPdf?: boolean;
  /**
   * Contrat 2.11 allumé SEULEMENT (absent : bloc d'avant, inchangé) : l'avenant que « Proposer » mettrait en place,
   * lu côté serveur sur la version EN VIGUEUR ; `null` : rien à proposer (ou une ligne est déjà en cours).
   */
  aProposer?: { numero: 1 | 2 | 3 | 4; versionCible: string } | null;
}) {
  const [retour, setRetour] = useState<{ ok: boolean; message: string } | null>(null);
  const [enCours, demarrer] = useTransition();

  const agir = (fn: () => Promise<{ ok: boolean; message: string }>) =>
    demarrer(async () => setRetour(await appelSur(fn)));

  // Les trois gestes qui touchent l'apporteur (e-mail, ou retrait de l'offre) passent par un
  // aperçu : le premier clic montre ce qui va se passer, « Confirmer » seulement agit.
  const [apercu, setApercu] = useState<ApercuOk | null>(null);
  const demanderApercu = (geste: Geste) =>
    demarrer(async () => {
      setRetour(null);
      const r = await appelSur(() => apercuAvenantAction({ apporteurId, geste }));
      if (r.ok) setApercu(r);
      else setRetour({ ok: false, message: r.message });
    });
  const confirmer = (geste: Geste, sansEmail = false) => {
    // La version montrée à l'aperçu part avec le clic : le serveur refuse si elle n'est plus celle en vigueur.
    const versionAffichee = apercu?.versionCible;
    setApercu(null);
    agir(() =>
      geste === "proposer"
        ? proposerAvenantAction({
            apporteurId,
            ...(versionAffichee ? { versionAffichee } : {}),
            ...(sansEmail ? { sansEmail } : {}),
          })
        : geste === "relancer"
          ? relancerAvenantAction({ apporteurId, ...(versionAffichee ? { versionAffichee } : {}) })
          : retirerPropositionAvenantAction({ apporteurId }),
    );
  };
  const allume = aProposer !== undefined;
  const nomAProposer = aProposer
    ? `l'avenant n° ${aProposer.numero} (version ${aProposer.versionCible})`
    : "l'avenant 2.8";
  const LIBELLE_CONFIRMER: Record<Geste, string> = {
    proposer: `Confirmer : proposer ${nomAProposer}`,
    relancer: "Confirmer : relancer",
    retirer: "Confirmer : retirer la proposition",
  };

  const proposable = allume
    ? eligibilite && aProposer !== null
    : eligibilite && (!ligne || !ACTIFS.has(ligne.statut));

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

      {apercu ? (
        <div
          role="region"
          aria-label="Aperçu avant envoi"
          className="flex flex-col gap-[var(--space-admin-2)] rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] p-[var(--space-admin-3)]"
        >
          <p className="font-semibold">Voici ce qui va se passer :</p>
          {apercu.lignes.map((l) => (
            <p key={l}>{l}</p>
          ))}
          {apercu.email ? (
            <>
              <p>
                E-mail à <strong>{apercu.email.destinataire}</strong>, objet « {apercu.email.sujet}{" "}
                ».
              </p>
              <LecteurEmail
                apercu={apercu.email.apercu}
                titre={`Aperçu : ${apercu.email.sujet}`}
                liensOuvrables
              />
            </>
          ) : null}
          <div className="flex flex-wrap gap-[var(--space-admin-2)]">
            <button
              type="button"
              className="admin-button-secondary"
              style={{ whiteSpace: "normal" }}
              disabled={enCours}
              onClick={() => confirmer(apercu.geste)}
            >
              {LIBELLE_CONFIRMER[apercu.geste]}
            </button>
            {apercu.geste === "proposer" ? (
              <button
                type="button"
                className="admin-button-secondary"
                style={{ whiteSpace: "normal" }}
                disabled={enCours}
                onClick={() => confirmer("proposer", true)}
              >
                Déposer dans son espace, sans e-mail
              </button>
            ) : null}
            <button
              type="button"
              className="admin-button-secondary"
              disabled={enCours}
              onClick={() => setApercu(null)}
            >
              Annuler
            </button>
          </div>
        </div>
      ) : null}

      {ligne ? (
        <>
          <p>
            {(allume ||
              ligne.versionCible === "2.11" ||
              ligne.versionCible === "2.12" ||
              ligne.versionCible === "2.13") &&
            ligne.versionCible
              ? `Dernier avenant (version ${ligne.versionCible}) — état : `
              : "État : "}
            <strong>{LIBELLE_STATUT[ligne.statut]}</strong>
          </p>
          <p>Proposé le {ligne.proposeLe}</p>
          {ligne.relanceLe ? <p>Relancé le {ligne.relanceLe}</p> : null}
          {ligne.accepteLe ? <p>Accepté le {ligne.accepteLe}</p> : null}
          {ligne.enregistreLe ? <p>Date d&apos;effet : {ligne.enregistreLe}</p> : null}
          {ligne.aPreuve ? (
            <p>
              {ligne.statut === "decline"
                ? "Preuve du refus enregistrée."
                : "Preuve d'acceptation enregistrée."}
            </p>
          ) : null}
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
            style={{ whiteSpace: "normal" }}
            disabled={enCours}
            onClick={() => demanderApercu("proposer")}
          >
            {allume ? `Proposer ${nomAProposer}` : "Proposer l'avenant 2.8"}
          </button>
          {allume && aProposer ? (
            <p className="mt-1 text-[color:var(--color-admin-fg-muted)]">
              {`Version en vigueur → ${aProposer.versionCible}. L'e-mail « avenant proposé » partira, sauf si vous choisissez le dépôt sans e-mail.`}
            </p>
          ) : versionSignee ? (
            <p className="mt-1 text-[color:var(--color-admin-fg-muted)]">
              Version signée {versionSignee} → 2.8. L&apos;e-mail « avenant proposé » partira, sauf
              si vous choisissez le dépôt sans e-mail.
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
              onClick={() => demanderApercu("relancer")}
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
            onClick={() => demanderApercu("retirer")}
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
            {ligne.versionCible === "2.13"
              ? "Avenant n° 4 (PDF)"
              : ligne.versionCible === "2.12"
                ? "Avenant n° 3 (PDF)"
                : ligne.versionCible === "2.11"
                  ? "Avenant n° 2 (PDF)"
                  : "Avenant 2.8 (PDF)"}
          </a>
        ) : (
          <p className="text-[color:var(--color-admin-fg-muted)]">
            PDF de l&apos;avenant : réservé à l&apos;administration.
          </p>
        )
      ) : null}

      {allume && !proposable && !ligne ? (
        <p className="text-[color:var(--color-admin-fg-muted)]">
          Non éligible : aucun avenant à proposer pour la version en vigueur de son contrat.
        </p>
      ) : null}
      {!allume && !proposable && !ligne ? (
        <p className="text-[color:var(--color-admin-fg-muted)]">
          Non éligible : actif, contresigné, en version antérieure à 2.8, non résilié, hors dossier
          d&apos;essai.
        </p>
      ) : null}
    </div>
  );
}
