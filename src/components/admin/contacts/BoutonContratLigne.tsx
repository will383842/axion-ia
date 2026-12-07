"use client";
// use-client: le dialogue ne se charge qu'au clic (le JS de l'aperçu n'alourdit pas la liste).

// « Envoyer le contrat » SUR LA LIGNE de la liste des candidats apporteurs
// (2026-12-07, demande de Will : ne jamais oublier un retenu sans contrat).
//
// Aucune logique d'envoi ici : au clic seulement, on charge le même geste que la
// fiche (`BoutonOuvrirDossierContrat` : aperçu EXACT de l'e-mail, puis
// confirmation, puis `ouvrirDossierEtEnvoyerLienAction`) dans un <dialog> natif.
// Les gardes serveur sont inchangées ; ce bouton n'est qu'une porte de plus.
//
// Avant le clic : aucun import du geste, aucun appel serveur.

import { useEffect, useRef, useState, type ComponentType } from "react";

import { annoncerContratEnvoye } from "./AnnonceContratListe";

type GesteContrat = ComponentType<{
  readonly calendlyEventId: string;
  readonly libelle?: string;
  readonly secondaire?: boolean;
  readonly onEnvoye?: (message: string) => void;
}>;

export function BoutonContratLigne({
  calendlyEventId,
  nom,
}: {
  readonly calendlyEventId: string;
  /** Le nom affiché dans le titre du dialogue (« Contrat pour … »). */
  readonly nom: string;
}): React.ReactElement {
  const [ouvert, setOuvert] = useState(false);
  const [Geste, setGeste] = useState<GesteContrat | null>(null);
  const [echec, setEchec] = useState(false);
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  // Le dialogue s'ouvre quand il existe dans le DOM (après le clic).
  useEffect(() => {
    const d = dialogRef.current;
    if (!ouvert || !d || d.open) return;
    if (typeof d.showModal === "function") d.showModal();
    else d.setAttribute("open", "");
  }, [ouvert]);

  function ouvrir(): void {
    setEchec(false);
    setOuvert(true);
    if (Geste) return;
    import("./BoutonOuvrirDossierContrat").then(
      (m) => setGeste(() => m.BoutonOuvrirDossierContrat),
      () => setEchec(true),
    );
  }

  function fermer(): void {
    const d = dialogRef.current;
    if (d && typeof d.close === "function") d.close();
    setOuvert(false);
  }

  return (
    // relative z-[2] : au-dessus du lien étiré de la ligne cliquable.
    <div className="relative z-[2]">
      <button type="button" className="admin-button" onClick={ouvrir}>
        Envoyer le contrat
      </button>
      {ouvert ? (
        <dialog
          ref={dialogRef}
          aria-labelledby={`contrat-ligne-${calendlyEventId}`}
          onClose={() => setOuvert(false)}
          className="m-auto max-h-[90vh] w-[min(56rem,92vw)] overflow-y-auto rounded-[var(--radius-admin-lg)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] p-[var(--space-admin-5)] text-[color:var(--color-admin-fg)] backdrop:bg-black/50"
        >
          <div className="flex flex-col gap-[var(--space-admin-4)]">
            <div className="flex items-start justify-between gap-[var(--space-admin-3)]">
              <h2 id={`contrat-ligne-${calendlyEventId}`} className="admin-h2">
                Contrat pour {nom}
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
            ) : Geste ? (
              <Geste
                calendlyEventId={calendlyEventId}
                libelle="Voir l'aperçu de l'e-mail"
                onEnvoye={(message) => annoncerContratEnvoye(message, nom)}
              />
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
    </div>
  );
}
