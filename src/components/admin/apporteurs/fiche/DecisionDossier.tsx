"use client";
// use-client: choix de l'issue du dossier (état local, useTransition + Server Actions)

// Les trois issues d'un dossier signé : oui (contresigner), à compléter, non définitif.
// Toujours un aperçu de l'e-mail, puis une confirmation.

import { useState, useTransition } from "react";

import {
  apercuDecisionAction,
  appliquerDecisionAction,
} from "@/features/apporteurs-reseau/actions-apporteurs";
import type { Decision } from "@/features/apporteurs-reseau/verification";

import { useSignalerReussite } from "./BlocDecision";
import { ApercuEmail, MessageRetour, type EmailApercu } from "./ApercuEmail";

const LIBELLE: Record<Decision, { bouton: string; envoyer: string }> = {
  contresigner: { bouton: "Oui, contresigner", envoyer: "Contresigner et envoyer le contrat" },
  a_completer: { bouton: "À compléter", envoyer: "Envoyer la demande de complément" },
  refuser: { bouton: "Non, définitif", envoyer: "Envoyer le refus" },
};

export function DecisionDossier({
  apporteurId,
  blocageContresignature = null,
}: {
  apporteurId: string;
  /** Registre indisponible sans Kbis conforme : contresigner est impossible (le serveur refuse aussi). */
  blocageContresignature?: string | null;
}) {
  const onReussite = useSignalerReussite();
  const [note, setNote] = useState("");
  const [choix, setChoix] = useState<Decision | null>(null);
  const [email, setEmail] = useState<EmailApercu | null>(null);
  // Texte principal réécrit (null = texte d'origine) ; appliqué à l'aperçu ET à l'envoi.
  const [texte, setTexte] = useState<string | null>(null);
  const [retour, setRetour] = useState<{ ok: boolean; message: string } | null>(null);
  // Contresignature (10/10) : nom absent du registre → alerte + case à cocher, jamais un blocage.
  const [alerteNom, setAlerteNom] = useState<string | null>(null);
  const [nomVerifie, setNomVerifie] = useState(false);
  // Registre muet mais Kbis conforme reçu : case « vérifié sur le Kbis » exigée.
  const [alerteKbis, setAlerteKbis] = useState<string | null>(null);
  const [kbisVerifie, setKbisVerifie] = useState(false);
  const [enCours, demarrer] = useTransition();
  const fermer = () => {
    setEmail(null);
    setChoix(null);
    setTexte(null);
    setAlerteNom(null);
    setNomVerifie(false);
    setAlerteKbis(null);
    setKbisVerifie(false);
  };

  const preparer = (d: Decision) =>
    demarrer(async () => {
      setRetour(null);
      const r = await apercuDecisionAction({ apporteurId, decision: d, note });
      if (r.ok) {
        setChoix(d);
        setTexte(null);
        setEmail(r.email);
        setAlerteNom(r.alerteNom ?? null);
        setNomVerifie(false);
        setAlerteKbis(r.alerteKbis ?? null);
        setKbisVerifie(false);
      } else {
        setRetour(r);
      }
    });
  const actualiser = (t: string | null) =>
    demarrer(async () => {
      if (!choix) return;
      setRetour(null);
      const r = await apercuDecisionAction({ apporteurId, decision: choix, note, texte: t });
      if (r.ok) {
        setTexte(t);
        setEmail(r.email);
        setAlerteNom(r.alerteNom ?? null);
        setAlerteKbis(r.alerteKbis ?? null);
      } else {
        setRetour(r);
      }
    });
  const confirmer = () =>
    demarrer(async () => {
      if (!choix) return;
      const r = await appliquerDecisionAction({
        apporteurId,
        decision: choix,
        note,
        texte,
        nomVerifie,
        kbisVerifie,
      });
      if (r.ok) onReussite(r.message);
      else setRetour(r);
      if (r.ok) fermer();
    });

  return (
    <div className="flex flex-col gap-[var(--space-admin-3)]">
      <label className="flex flex-col gap-[var(--space-admin-1)]">
        <span className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
          Note pour l&apos;apporteur (facultative ; reprise dans l&apos;e-mail « à compléter » ou «
          non »)
        </span>
        <textarea
          className="admin-textarea min-h-[90px]"
          value={note}
          maxLength={2000}
          onChange={(e) => setNote(e.target.value)}
          disabled={enCours}
        />
      </label>
      {!email ? (
        <div className="flex flex-wrap items-center gap-[var(--space-admin-2)]">
          <button
            type="button"
            className="admin-button"
            disabled={enCours || blocageContresignature !== null}
            onClick={() => preparer("contresigner")}
          >
            {LIBELLE.contresigner.bouton}
          </button>
          <button
            type="button"
            className="admin-button-secondary"
            disabled={enCours}
            onClick={() => preparer("a_completer")}
          >
            {LIBELLE.a_completer.bouton}
          </button>
          <button
            type="button"
            className="admin-button-secondary"
            disabled={enCours}
            onClick={() => preparer("refuser")}
          >
            {LIBELLE.refuser.bouton}
          </button>
          {blocageContresignature ? (
            <p className="basis-full text-[length:var(--text-admin-sm)] font-semibold text-[color:var(--color-admin-warning-fg)]">
              {blocageContresignature}
            </p>
          ) : null}
        </div>
      ) : (
        <ApercuEmail
          email={email}
          libelleEnvoyer={choix ? LIBELLE[choix].envoyer : "Envoyer"}
          occupe={enCours}
          onEnvoyer={confirmer}
          texte={texte}
          onActualiserTexte={actualiser}
          onAnnuler={fermer}
          envoiBloque={
            choix === "contresigner" &&
            ((alerteNom !== null && !nomVerifie) || (alerteKbis !== null && !kbisVerifie))
          }
          avantEnvoi={
            choix === "contresigner" && (alerteNom || alerteKbis) ? (
              <>
                {alerteNom ? (
                  <div
                    role="alert"
                    className="flex flex-col gap-[var(--space-admin-2)] rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-danger-border)] bg-[color:var(--color-admin-danger-bg)] p-[var(--space-admin-3)] text-[color:var(--color-admin-danger-fg)]"
                  >
                    <p className="font-semibold">⚠️ {alerteNom}</p>
                    <label className="flex items-start gap-[var(--space-admin-2)]">
                      <input
                        type="checkbox"
                        checked={nomVerifie}
                        onChange={(e) => setNomVerifie(e.target.checked)}
                        disabled={enCours}
                      />
                      <span>
                        J&apos;ai vérifié : cette personne a bien le droit d&apos;engager cette
                        entreprise
                      </span>
                    </label>
                  </div>
                ) : null}
                {alerteKbis ? (
                  <div
                    role="alert"
                    className="flex flex-col gap-[var(--space-admin-2)] rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-danger-border)] bg-[color:var(--color-admin-danger-bg)] p-[var(--space-admin-3)] text-[color:var(--color-admin-danger-fg)]"
                  >
                    <p className="font-semibold">⚠️ {alerteKbis}</p>
                    <label className="flex items-start gap-[var(--space-admin-2)]">
                      <input
                        type="checkbox"
                        checked={kbisVerifie}
                        onChange={(e) => setKbisVerifie(e.target.checked)}
                        disabled={enCours}
                      />
                      <span>
                        J&apos;ai vérifié sur le Kbis : SIREN identique au contrat, entreprise en
                        activité (non radiée), Kbis de moins de 3 mois, code NAF
                      </span>
                    </label>
                  </div>
                ) : null}
              </>
            ) : null
          }
        />
      )}
      <MessageRetour retour={retour} />
    </div>
  );
}
