/**
 * Content Generator — historique d'un modèle + bouton « Restaurer cette version ».
 * Réservé aux administrateurs (affiché seulement si `peutRestaurer`, et la Server
 * Action refuse de toute façon un éditeur). Confirmation avant chaque restauration.
 */

"use client";
// use-client: confirmation navigateur + état d'attente de la Server Action.

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

export interface VersionAffichee {
  readonly id: string;
  readonly version: number;
  readonly dateLisible: string;
  readonly auteur: string | null;
  readonly apercu: string;
}

interface Props {
  readonly versions: ReadonlyArray<VersionAffichee>;
  readonly peutRestaurer: boolean;
  readonly restaurer: (historyId: string) => Promise<{ nouvelleVersion: number }>;
}

export function TemplateVersionsPanel({ versions, peutRestaurer, restaurer }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);

  if (versions.length === 0) {
    return <p className="admin-meta-block">Aucune version antérieure enregistrée.</p>;
  }

  function onRestaurer(v: VersionAffichee): void {
    const ok = window.confirm(
      `Restaurer la version ${v.version} ?\n\nElle sera copiée comme nouvelle version du modèle, qui sera réactivé s'il était désactivé. La version actuelle reste conservée dans l'historique.`,
    );
    if (!ok) return;
    startTransition(async () => {
      try {
        const r = await restaurer(v.id);
        setMessage(
          `Version ${v.version} restaurée : le modèle passe en version ${r.nouvelleVersion}.`,
        );
        router.refresh();
      } catch {
        setMessage("La restauration a échoué (droits insuffisants ou version introuvable).");
      }
    });
  }

  return (
    <div>
      {message ? (
        <p role="status" className="admin-meta-block">
          {message}
        </p>
      ) : null}
      <ul className="admin-list">
        {versions.map((v) => (
          <li key={v.id} className="admin-meta-block">
            <strong>Version {v.version}</strong> · {v.dateLisible}
            {v.auteur ? ` · par ${v.auteur}` : ""}
            <br />
            <span>{v.apercu}…</span>
            {peutRestaurer ? (
              <>
                {" "}
                <button
                  type="button"
                  className="admin-button-ghost"
                  disabled={pending}
                  onClick={() => onRestaurer(v)}
                >
                  {pending ? "Restauration…" : "Restaurer cette version"}
                </button>
              </>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
