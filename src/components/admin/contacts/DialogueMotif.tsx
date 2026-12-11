"use client";
// use-client: <dialog> + état local. Dialogue qui demande un motif obligatoire avant un geste.

import { useEffect, useRef, useState } from "react";

interface Props {
  readonly ouvert: boolean;
  readonly onFermer: () => void;
  readonly titre: string;
  readonly description: string;
  readonly libelleMotif: string;
  readonly confirmer: string;
  /** Case à cocher facultative (libellé, valeur de départ) : remise à sa valeur à chaque ouverture. */
  readonly caseACocher?: { readonly libelle: string; readonly cocheeParDefaut: boolean };
  /** Rend un message d'erreur en français, ou `null` si le geste a réussi. */
  readonly onValider: (motif: string, coche: boolean) => Promise<string | null>;
}

/** Rendu seulement quand le dialogue est ouvert : démonté à la fermeture, il repart vide. */
export function DialogueMotif(props: Props): React.ReactElement | null {
  if (!props.ouvert) return null;
  return <ContenuDialogue {...props} />;
}

function ContenuDialogue({
  ouvert,
  onFermer,
  titre,
  description,
  libelleMotif,
  confirmer,
  caseACocher,
  onValider,
}: Props): React.ReactElement {
  const ref = useRef<HTMLDialogElement | null>(null);
  const [motif, setMotif] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [coche, setCoche] = useState(caseACocher?.cocheeParDefaut ?? false);

  useEffect(() => {
    const el = ref.current;
    if (!el || !ouvert || el.open) return;
    if (typeof el.showModal === "function") el.showModal();
    else el.setAttribute("open", "");
  }, [ouvert]);

  const valider = async (): Promise<void> => {
    if (motif.trim().length < 3) {
      setErreur("Le motif est obligatoire (au moins 3 caractères).");
      return;
    }
    setEnCours(true);
    setErreur(null);
    try {
      const retour = await onValider(motif.trim(), coche);
      if (retour) setErreur(retour);
      else {
        setMotif("");
        onFermer();
      }
    } finally {
      setEnCours(false);
    }
  };

  return (
    <dialog
      ref={ref}
      className="admin-confirm-modal"
      aria-labelledby="dialogue-motif-titre"
      onClose={onFermer}
    >
      <h2 id="dialogue-motif-titre" style={{ marginTop: 0 }}>
        {titre}
      </h2>
      <p>{description}</p>
      <label htmlFor="dialogue-motif-champ" className="admin-label">
        {libelleMotif}
      </label>
      <textarea
        id="dialogue-motif-champ"
        className="admin-input"
        rows={3}
        maxLength={500}
        value={motif}
        onChange={(e) => setMotif(e.target.value)}
        aria-required="true"
        aria-describedby="dialogue-motif-aide"
      />
      <p className="admin-help" id="dialogue-motif-aide">
        Ne recopiez pas d&apos;adresse dans le motif.
      </p>
      {caseACocher ? (
        <label className="admin-help" style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <input type="checkbox" checked={coche} onChange={(e) => setCoche(e.target.checked)} />
          {caseACocher.libelle}
        </label>
      ) : null}
      {erreur ? (
        <p role="alert" className="admin-error">
          {erreur}
        </p>
      ) : null}
      <div style={{ display: "flex", gap: 8, marginTop: 16, justifyContent: "flex-end" }}>
        <button type="button" className="admin-button-ghost" onClick={onFermer} disabled={enCours}>
          Annuler
        </button>
        <button
          type="button"
          className="admin-button"
          onClick={() => void valider()}
          disabled={enCours}
          aria-busy={enCours}
        >
          {enCours ? "Patientez…" : confirmer}
        </button>
      </div>
    </dialog>
  );
}
