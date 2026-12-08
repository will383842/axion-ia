"use client";
// use-client: le dialogue ne se charge qu'au clic (le JS de l'aperçu n'alourdit pas la fiche).
//
// « Envoyer l'e-mail après l'échange » SUR LA FICHE d'un candidat apporteur. Aucune logique ici :
// au clic seulement, on charge le geste (`ApresEchangeGeste` : mot personnel, aperçu EXACT,
// « Confirmer l'envoi ») dans un <dialog> natif. Les gardes serveur sont celles des actions ; ce
// bouton n'est qu'une porte (le serveur revérifie droits et confirmation).
//
// Avant le clic : aucun import du geste, aucun appel serveur.

import { useEffect, useRef, useState, type ComponentType } from "react";

type Geste = ComponentType<{ readonly submissionId: string; readonly onEnvoye?: () => void }>;

export function BoutonApresEchange({
  submissionId,
  nom,
}: {
  readonly submissionId: string;
  /** Le prénom ou le nom affiché dans le titre du dialogue. */
  readonly nom: string;
}): React.ReactElement {
  const [ouvert, setOuvert] = useState(false);
  const [Contenu, setContenu] = useState<Geste | null>(null);
  const [echec, setEchec] = useState(false);
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const d = dialogRef.current;
    if (!ouvert || !d || d.open) return;
    if (typeof d.showModal === "function") d.showModal();
    else d.setAttribute("open", "");
  }, [ouvert]);

  function ouvrir(): void {
    setEchec(false);
    setOuvert(true);
    if (Contenu) return;
    import("./ApresEchangeGeste").then(
      (m) => setContenu(() => m.ApresEchangeGeste),
      () => setEchec(true),
    );
  }

  function fermer(): void {
    const d = dialogRef.current;
    if (d && typeof d.close === "function") d.close();
    setOuvert(false);
  }

  return (
    <>
      <button type="button" className="admin-button-secondary admin-button-sm" onClick={ouvrir}>
        Envoyer l&apos;e-mail après l&apos;échange
      </button>
      {ouvert ? (
        <dialog
          ref={dialogRef}
          aria-labelledby={`apres-echange-${submissionId}`}
          onClose={() => setOuvert(false)}
          className="m-auto max-h-[90vh] w-[min(56rem,92vw)] overflow-y-auto rounded-[var(--radius-admin-lg)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] p-[var(--space-admin-5)] text-[color:var(--color-admin-fg)] backdrop:bg-black/50"
        >
          <div className="flex flex-col gap-[var(--space-admin-4)]">
            <div className="flex items-start justify-between gap-[var(--space-admin-3)]">
              <h2 id={`apres-echange-${submissionId}`} className="admin-h2">
                E-mail après l&apos;échange : {nom}
              </h2>
              <button
                type="button"
                className="admin-button-secondary"
                onClick={fermer}
                aria-label="Fermer la fenêtre"
              >
                ×
              </button>
            </div>
            {echec ? (
              <p role="alert" className="text-[color:var(--color-admin-danger)]">
                Le chargement a échoué. Fermez puis réessayez.
              </p>
            ) : Contenu ? (
              <Contenu submissionId={submissionId} />
            ) : (
              <p role="status">Chargement…</p>
            )}
            <div>
              <button type="button" className="admin-button-secondary" onClick={fermer}>
                Fermer
              </button>
            </div>
          </div>
        </dialog>
      ) : null}
    </>
  );
}
