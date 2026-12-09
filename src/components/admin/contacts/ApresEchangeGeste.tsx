"use client";
// use-client: aperçu de l'e-mail à la demande, puis confirmation, sans recharger la fiche.
//
// Le geste « Envoyer l'e-mail après l'échange » : chargé par `import()` au clic seulement
// (`BoutonApresEchange`), pour que son JS n'alourdisse pas la fiche. Aucune logique d'envoi ici :
// l'aperçu (`apercuApresEchangeAction`) rend l'e-mail EXACT sans rien déposer ni écrire ; seul
// « Confirmer l'envoi » appelle `envoyerApresEchangeAction`, qui garde tous ses refus.

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";

import { LecteurEmail } from "@/components/admin/ui/LecteurEmail";
import {
  apercuApresEchangeAction,
  envoyerApresEchangeAction,
  type ApercuApresEchange,
} from "@/features/commercial-application/apres-echange-actions";

export function ApresEchangeGeste({
  submissionId,
  onEnvoye,
}: {
  readonly submissionId: string;
  readonly onEnvoye?: () => void;
}): React.ReactElement {
  const router = useRouter();
  const [mot, setMot] = useState("");
  const [apercu, setApercu] = useState<ApercuApresEchange | null>(null);
  const [retour, setRetour] = useState<{ ok: boolean; message: string } | null>(null);
  const [envoye, setEnvoye] = useState(false);
  const [enCours, lancer] = useTransition();
  const retourRef = useRef<HTMLParagraphElement | null>(null);

  function voir(): void {
    setRetour(null);
    lancer(async () => {
      setApercu(await apercuApresEchangeAction({ submissionId, motPersonnel: mot }));
    });
  }

  function confirmer(): void {
    lancer(async () => {
      const r = await envoyerApresEchangeAction({
        submissionId,
        motPersonnel: mot,
        confirmer: true,
      });
      setApercu(null);
      setRetour(r);
      if (r.ok) {
        setEnvoye(true);
        onEnvoye?.();
        router.refresh();
      }
      retourRef.current?.focus();
    });
  }

  const actions = (
    <div className="flex flex-wrap items-center gap-[var(--space-admin-3)]">
      <button type="button" className="admin-button" onClick={confirmer} disabled={enCours}>
        {enCours ? "Envoi…" : "Confirmer l'envoi"}
      </button>
      <button
        type="button"
        className="admin-button-secondary"
        onClick={() => setApercu(null)}
        disabled={enCours}
      >
        Annuler
      </button>
    </div>
  );

  return (
    <div className="flex flex-col gap-[var(--space-admin-3)]">
      {!envoye ? (
        <label className="flex flex-col gap-[var(--space-admin-1)]">
          <span>Mot personnel (facultatif)</span>
          <textarea
            className="admin-input"
            rows={3}
            maxLength={800}
            value={mot}
            onChange={(e) => {
              setMot(e.target.value);
              setApercu(null);
            }}
            disabled={enCours}
          />
        </label>
      ) : null}
      {apercu?.ok ? (
        <section
          aria-label="Aperçu de l'e-mail"
          className="flex flex-col gap-[var(--space-admin-3)] rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] p-[var(--space-admin-3)]"
        >
          {actions}
          {apercu.avertissement ? (
            <p role="status" className="text-[color:var(--color-admin-warning-fg)]">
              {apercu.avertissement}
            </p>
          ) : null}
          <p role="status">
            Ce clic envoie l&apos;e-mail ci-dessous à la personne, avec ses pièces jointes. Aucun
            contrat n&apos;est envoyé.
          </p>
          {apercu.piecesFabriquees.length > 0 ? (
            <p role="status">
              Pièces fabriquées à l&apos;envoi : {apercu.piecesFabriquees.join(", ")}.
            </p>
          ) : null}
          {apercu.manques.length > 0 ? (
            <p role="status" className="text-[color:var(--color-admin-warning-fg)]">
              Non joint (indisponible) : {apercu.manques.join(", ")}. L&apos;e-mail part sans.
            </p>
          ) : null}
          <LecteurEmail
            apercu={apercu.email.apercu}
            titre={`Aperçu : ${apercu.email.sujet}`}
            liensInertes
          />
          {actions}
        </section>
      ) : envoye ? null : (
        <div>
          <button type="button" className="admin-button" onClick={voir} disabled={enCours}>
            {enCours ? "Préparation de l'aperçu…" : "Voir l'aperçu de l'e-mail"}
          </button>
        </div>
      )}
      {apercu && !apercu.ok ? (
        <p role="alert" className="text-[color:var(--color-admin-danger)]">
          {apercu.message}
        </p>
      ) : null}
      {retour ? (
        <p
          ref={retourRef}
          tabIndex={-1}
          role={retour.ok ? "status" : "alert"}
          className={
            retour.ok
              ? "text-[color:var(--color-admin-success)]"
              : "text-[color:var(--color-admin-danger)]"
          }
        >
          {retour.message}
        </p>
      ) : null}
    </div>
  );
}
