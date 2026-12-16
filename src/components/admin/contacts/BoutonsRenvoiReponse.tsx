"use client";
// use-client: boutons interactifs « Renvoyer » et « Renvoyer à une autre adresse » (lot L4c).

import { useState, useTransition } from "react";
import { renvoyerReponseAction } from "@/features/admin-submissions/reply-actions";
import { libelleRefusEnvoi } from "@/features/admin-submissions/libelles-renvoi";

interface Props {
  readonly replyId: string;
  /** Faux quand l'adresse n'existe pas : seule « autre adresse » a un sens. */
  readonly memeAdresse?: boolean;
}

/**
 * Le renvoi écrit une NOUVELLE réponse ; l'ancienne reste telle quelle dans le fil. Le jeton du
 * formulaire est tiré une fois à l'affichage : deux clics sur le même geste ne font qu'une réponse.
 */
export function BoutonsRenvoiReponse({ replyId, memeAdresse = true }: Props): React.ReactElement {
  const [jeton, setJeton] = useState(() => crypto.randomUUID());
  const [enCours, startTransition] = useTransition();
  const [fait, setFait] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [autreOuverte, setAutreOuverte] = useState(false);
  const [adresse, setAdresse] = useState("");

  function renvoyer(autreAdresse?: string): void {
    setErreur(null);
    startTransition(async () => {
      const r = await renvoyerReponseAction({
        replyId,
        jeton,
        ...(autreAdresse ? { autreAdresse } : {}),
      });
      if (r.ok) setFait(true);
      else {
        // Une ligne créée mais restée en échec : le geste suivant est un NOUVEAU geste.
        if (r.replyId) setJeton(crypto.randomUUID());
        setErreur(libelleRefusEnvoi(r.error));
      }
    });
  }

  if (fait) {
    return (
      <p role="status" className="mt-3 text-sm">
        Nouvelle réponse enregistrée : elle apparaît en haut de la liste.
      </p>
    );
  }

  return (
    <div className="mt-3 space-y-2">
      <div className="flex flex-wrap gap-2">
        {memeAdresse && (
          <button
            type="button"
            disabled={enCours}
            className="admin-button-ghost"
            onClick={() => renvoyer()}
          >
            {enCours ? "Renvoi en cours…" : "Renvoyer"}
          </button>
        )}
        <button
          type="button"
          disabled={enCours}
          aria-expanded={autreOuverte}
          className="admin-button-ghost"
          onClick={() => setAutreOuverte((o) => !o)}
        >
          Renvoyer à une autre adresse
        </button>
      </div>
      {autreOuverte && (
        <div className="admin-field">
          <label htmlFor={`renvoi-adresse-${replyId}`} className="admin-label">
            Autre adresse e-mail
          </label>
          <div className="flex flex-wrap gap-2">
            <input
              id={`renvoi-adresse-${replyId}`}
              type="email"
              autoComplete="off"
              value={adresse}
              onChange={(e) => setAdresse(e.target.value)}
              maxLength={254}
              className="admin-input"
              disabled={enCours}
            />
            <button
              type="button"
              disabled={enCours || adresse.trim() === ""}
              className="admin-button"
              onClick={() => renvoyer(adresse.trim())}
            >
              Envoyer à cette adresse
            </button>
          </div>
          <p className="mt-1 text-sm text-[color:var(--color-admin-fg-muted)]">
            La demande garde son adresse d&apos;origine.
          </p>
        </div>
      )}
      {erreur && (
        <p role="alert" className="text-sm text-[color:var(--color-admin-danger-fg)]">
          {erreur}
        </p>
      )}
    </div>
  );
}
