"use client";
// use-client: <dialog> modal (showModal), champs contrôlés et geste serveur asynchrone.

// « À appeler » : noter un appel (joint ou non, notes, décision). Le serveur revérifie tout
// (droits, règle du 2e appel, dates, motif) : cet écran n'est qu'une porte.

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { noterAppelAction } from "@/features/commercial-application/appels-relance-actions";
import { decisionsPermises, type DecisionAppel } from "@/lib/commercial-application/a-appeler";

interface Props {
  readonly apporteurId: string;
  readonly nom: string;
  /** Nombre d'appels déjà notés : au 2e, la décision est définitive. */
  readonly nombreAppels: number;
  readonly onClose: () => void;
}

const LIBELLE: Readonly<Record<DecisionAppel, string>> = {
  va_signer: "Il va signer",
  rappeler: "Rappeler le…",
  clore: "Clore",
};

function jourDans(n: number): string {
  const d = new Date(Date.now() + n * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(d);
}

function racineConsole(): HTMLElement {
  return (
    document.querySelector<HTMLElement>(".admin-layout-v2, .admin-v2, .admin-layout") ??
    document.body
  );
}

export function DialogNoterAppel({
  apporteurId,
  nom,
  nombreAppels,
  onClose,
}: Props): React.ReactElement | null {
  const ref = useRef<HTMLDialogElement | null>(null);
  const permises = decisionsPermises(nombreAppels);
  const [joint, setJoint] = useState(true);
  const [notes, setNotes] = useState("");
  const [decision, setDecision] = useState<DecisionAppel>(permises[0] as DecisionAppel);
  const [revoirLe, setRevoirLe] = useState(jourDans(3));
  const [renvoyer, setRenvoyer] = useState(true);
  const [motif, setMotif] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);
  // Le message du serveur (ex. « Le lien expire le JJ/MM : renvoyez-le. ») reste affiché : le
  // dialogue ne se ferme qu'au clic sur « Fermer ».
  const [fait, setFait] = useState<string | null>(null);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  function choisir(d: DecisionAppel): void {
    setDecision(d);
    setRevoirLe(jourDans(d === "va_signer" ? 7 : 3));
  }

  async function confirmer(): Promise<void> {
    setEnCours(true);
    setErreur(null);
    try {
      const r = await noterAppelAction({
        apporteurId,
        joint,
        decision,
        ...(notes.trim() ? { notes: notes.trim() } : {}),
        ...(decision !== "clore" ? { revoirLe } : {}),
        ...(decision === "va_signer" ? { renvoyerLien: renvoyer } : {}),
        ...(decision === "clore" ? { motif: motif.trim() } : {}),
      });
      if (!r.ok) setErreur(r.message);
      else setFait(r.message);
    } catch {
      setErreur("Le geste a été interrompu : rechargez la page pour voir ce qui est parti.");
    } finally {
      setEnCours(false);
    }
  }

  const peut = !enCours && (decision !== "clore" || motif.trim().length >= 3);

  return createPortal(
    <dialog
      ref={ref}
      aria-labelledby="appel-titre"
      onCancel={(e) => {
        if (enCours) e.preventDefault();
      }}
      onClose={() => {
        if (!enCours) onClose();
      }}
      className="admin-confirm-modal"
    >
      <h2 id="appel-titre" className="admin-h2">
        Noter l&apos;appel · {nom}
      </h2>
      <div className="mt-[var(--space-admin-4)] flex flex-col gap-[var(--space-admin-3)]">
        <fieldset className="flex gap-[var(--space-admin-4)]">
          <legend className="sr-only">Résultat de l&apos;appel</legend>
          <label className="flex items-center gap-[var(--space-admin-1)]">
            <input type="radio" checked={joint} onChange={() => setJoint(true)} /> Joint
          </label>
          <label className="flex items-center gap-[var(--space-admin-1)]">
            <input type="radio" checked={!joint} onChange={() => setJoint(false)} /> Pas joint
          </label>
        </fieldset>
        <label className="flex flex-col gap-[var(--space-admin-1)]">
          Notes (facultatif)
          <textarea
            value={notes}
            maxLength={2000}
            rows={3}
            onChange={(e) => setNotes(e.target.value)}
            className="admin-input"
          />
        </label>
        <label className="flex flex-col gap-[var(--space-admin-1)]">
          Décision
          <select
            value={decision}
            onChange={(e) => choisir(e.target.value as DecisionAppel)}
            className="admin-input"
          >
            {permises.map((d) => (
              <option key={d} value={d}>
                {LIBELLE[d]}
              </option>
            ))}
          </select>
        </label>
        {nombreAppels >= 1 ? (
          <p className="text-[length:var(--text-admin-xs)]">
            Deuxième appel : la décision est définitive (il signe, ou on clôt).
          </p>
        ) : null}
        {decision !== "clore" ? (
          <label className="flex flex-col gap-[var(--space-admin-1)]">
            {decision === "va_signer" ? "Vérifier le" : "Rappeler le"}
            <input
              type="date"
              value={revoirLe}
              min={jourDans(1)}
              max={jourDans(60)}
              onChange={(e) => setRevoirLe(e.target.value)}
              className="admin-input"
            />
          </label>
        ) : null}
        {decision === "va_signer" ? (
          <label className="flex items-center gap-[var(--space-admin-2)]">
            <input
              type="checkbox"
              checked={renvoyer}
              onChange={(e) => setRenvoyer(e.target.checked)}
            />
            Renvoyer le lien maintenant
          </label>
        ) : null}
        {decision === "clore" ? (
          <>
            <label className="flex flex-col gap-[var(--space-admin-1)]">
              Motif (obligatoire)
              <input
                type="text"
                value={motif}
                maxLength={500}
                onChange={(e) => setMotif(e.target.value)}
                className="admin-input"
              />
            </label>
            <p className="text-[length:var(--text-admin-xs)]">
              Le lien cessera de fonctionner. Aucun e-mail. Rien n&apos;est effacé. Rouvrable depuis
              le dossier (« Remettre dans le réseau »).
            </p>
          </>
        ) : null}
      </div>
      {fait ? (
        <p role="status" className="mt-[var(--space-admin-3)]">
          {fait}
        </p>
      ) : null}
      {erreur ? (
        <p
          role="alert"
          className="mt-[var(--space-admin-3)] text-[color:var(--color-admin-danger)]"
        >
          {erreur}
        </p>
      ) : null}
      <div className="mt-[var(--space-admin-4)] flex justify-end gap-[var(--space-admin-3)]">
        {fait ? (
          <button type="button" className="admin-button" onClick={onClose}>
            Fermer
          </button>
        ) : (
          <>
            <button
              type="button"
              className="admin-button-secondary"
              disabled={enCours}
              onClick={() => ref.current?.close()}
            >
              Annuler
            </button>
            <button
              type="button"
              className="admin-button"
              disabled={!peut}
              onClick={() => void confirmer()}
            >
              Enregistrer l&apos;appel
            </button>
          </>
        )}
      </div>
    </dialog>,
    racineConsole(),
  );
}
