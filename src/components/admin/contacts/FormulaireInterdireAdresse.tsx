"use client";
// use-client: formulaire contrôlé + Server Action.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { interdireAdresseAction } from "@/features/admin-calendly/interdictions-actions";

export function FormulaireInterdireAdresse(): React.ReactElement {
  const router = useRouter();
  const [adresse, setAdresse] = useState("");
  const [motif, setMotif] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [fait, setFait] = useState(false);
  const [enCours, setEnCours] = useState(false);

  const envoyer = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setEnCours(true);
    setErreur(null);
    setFait(false);
    try {
      const r = await interdireAdresseAction(adresse, motif);
      if (!r.ok) {
        setErreur(r.error);
        return;
      }
      setAdresse("");
      setMotif("");
      setFait(true);
      router.refresh();
    } finally {
      setEnCours(false);
    }
  };

  return (
    <form
      onSubmit={(e) => void envoyer(e)}
      className="admin-card"
      aria-label="Interdire une adresse"
    >
      <h2 className="admin-h2">Interdire une adresse</h2>
      <label htmlFor="interdire-adresse" className="admin-label">
        Adresse e-mail
      </label>
      <input
        id="interdire-adresse"
        type="email"
        className="admin-input"
        value={adresse}
        onChange={(e) => setAdresse(e.target.value)}
        autoComplete="off"
        required
      />
      <label htmlFor="interdire-motif" className="admin-label">
        Motif (obligatoire)
      </label>
      <textarea
        id="interdire-motif"
        className="admin-input"
        rows={2}
        maxLength={500}
        value={motif}
        onChange={(e) => setMotif(e.target.value)}
        required
        aria-describedby="interdire-motif-aide"
      />
      <p className="admin-help" id="interdire-motif-aide">
        Ne recopiez pas d&apos;adresse dans le motif.
      </p>
      {erreur ? (
        <p role="alert" className="admin-error">
          {erreur}
        </p>
      ) : null}
      {fait ? <p role="status">Adresse interdite.</p> : null}
      <p style={{ marginTop: 12 }}>
        <button type="submit" className="admin-button" disabled={enCours} aria-busy={enCours}>
          {enCours ? "Patientez…" : "Interdire l'adresse"}
        </button>
      </p>
    </form>
  );
}
