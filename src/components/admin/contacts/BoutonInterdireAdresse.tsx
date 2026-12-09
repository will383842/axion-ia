"use client";
// use-client: ouvre le dialogue de motif, appelle la Server Action et rafraîchit la page.
// Sans `interditId` : « Interdire cette adresse ». Avec : « Lever l'interdiction ».

import { useState } from "react";
import { DialoguesInterdiction, type GesteInterdiction } from "./DialoguesInterdiction";

export function BoutonInterdireAdresse({
  adresse,
  interditId = null,
  compact = false,
}: {
  readonly adresse: string;
  readonly interditId?: string | null;
  /** Dans une ligne de liste : petit bouton, libellé court. */
  readonly compact?: boolean;
}): React.ReactElement {
  const [geste, setGeste] = useState<GesteInterdiction | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  return (
    <>
      <button
        type="button"
        className={compact ? "admin-button-ghost admin-button-sm" : "admin-button-ghost"}
        onClick={() => {
          setMessage(null);
          setGeste(interditId ? "lever" : "interdire");
        }}
      >
        {interditId
          ? "Lever l'interdiction"
          : compact
            ? "Interdire de réserver"
            : "Interdire cette adresse"}
      </button>
      {message ? (
        <span role="status" className="admin-help">
          {" "}
          {message}
        </span>
      ) : null}
      <DialoguesInterdiction
        geste={geste}
        adresse={adresse}
        interditId={interditId}
        onFermer={() => setGeste(null)}
        onMessage={setMessage}
      />
    </>
  );
}
