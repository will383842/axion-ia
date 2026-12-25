"use client";
// use-client: copier dans le presse-papiers et télécharger les codes (aucun envoi au serveur).

import { useRef, useState } from "react";

interface Props {
  codes: readonly string[];
}

/** Les codes de secours, affichés UNE seule fois : à copier ou à télécharger. */
export function CodesSecours({ codes }: Props) {
  const [message, setMessage] = useState("");
  const titreRef = useRef<HTMLHeadingElement>(null);
  const texte = codes.join("\n");

  async function copier() {
    try {
      await navigator.clipboard.writeText(texte);
      setMessage("Codes copiés.");
    } catch {
      setMessage("Copie impossible : recopiez les codes à la main.");
    }
  }

  function telecharger() {
    const url = URL.createObjectURL(new Blob([`${texte}\n`], { type: "text/plain" }));
    const lien = document.createElement("a");
    lien.href = url;
    lien.download = "axion-ia-codes-de-secours.txt";
    lien.click();
    URL.revokeObjectURL(url);
    setMessage("Fichier téléchargé.");
  }

  return (
    <section aria-labelledby="codes-secours-titre" className="mt-[var(--space-admin-5)]">
      <h2 id="codes-secours-titre" ref={titreRef} tabIndex={-1} className="admin-card-label">
        Vos codes de secours
      </h2>
      <p className="admin-meta-small">
        Gardez-les en lieu sûr. Chaque code ne sert qu&apos;une fois, si vous perdez votre
        téléphone. Ils ne seront plus affichés après cette page.
      </p>
      <ul className="admin-2fa-code" aria-label="Liste des codes de secours">
        {codes.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
      <div className="mt-[var(--space-admin-3)] flex gap-[var(--space-admin-3)]">
        <button type="button" className="admin-button" onClick={copier}>
          Copier les codes
        </button>
        <button type="button" className="admin-button" onClick={telecharger}>
          Télécharger les codes
        </button>
      </div>
      <p role="status" aria-live="polite" className="admin-meta-small">
        {message}
      </p>
    </section>
  );
}
