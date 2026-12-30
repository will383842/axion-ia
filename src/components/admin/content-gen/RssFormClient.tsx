"use client";
// use-client: useState pour capture d'erreur Server Action + startTransition.

import { useState, useTransition } from "react";
import { AdminFormError } from "@/components/admin/ui/AdminFormError";
import type { ResultatAction } from "@/server/actions/content-gen/_roles";
import { RSS_LANGUAGE_DEFAULT, RSS_VERTICALE_OPTIONS } from "./rss-verticale-options";

interface Props {
  /** Renvoie `{ ok:false, message }` pour un refus (jamais d'erreur levée attendue). */
  action: (formData: FormData) => Promise<ResultatAction | void>;
}

export function RssFormClient({ action }: Props): React.ReactElement {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setError(null);
    startTransition(async () => {
      try {
        const r = await action(fd);
        if (r && !r.ok) setError(r.message);
      } catch (err: unknown) {
        // NEXT_REDIRECT est une erreur spéciale — ne pas l'intercepter
        if (err instanceof Error && err.message === "NEXT_REDIRECT") throw err;
        if (
          err != null &&
          typeof err === "object" &&
          "digest" in err &&
          typeof (err as { digest: unknown }).digest === "string" &&
          (err as { digest: string }).digest.startsWith("NEXT_REDIRECT")
        ) {
          throw err;
        }
        // Le texte d'une erreur levée est masqué en production : message fixe, saisie conservée.
        setError("L'opération a échoué. Réessayez ; votre saisie est conservée.");
      }
    });
  }

  return (
    <form onSubmit={handleSubmit}>
      <div className="admin-filters-grid">
        <div className="admin-field">
          <label htmlFor="url" className="admin-label">
            URL flux
          </label>
          <input
            id="url"
            name="url"
            type="url"
            required
            className="admin-input"
            placeholder="https://example.com/feed.xml"
          />
        </div>
        <div className="admin-field">
          <label htmlFor="name" className="admin-label">
            Nom
          </label>
          <input id="name" name="name" required className="admin-input" />
        </div>
      </div>
      <div className="admin-filters-grid">
        <div className="admin-field">
          <label htmlFor="tags" className="admin-label">
            Étiquettes (séparées par des virgules)
          </label>
          <input
            id="tags"
            name="tags"
            className="admin-input"
            placeholder="actualite-ia, reglementation"
          />
        </div>
        <div className="admin-field">
          <label htmlFor="pollIntervalMin" className="admin-label">
            Intervalle (min)
          </label>
          <input
            id="pollIntervalMin"
            name="pollIntervalMin"
            type="number"
            min="5"
            max="1440"
            defaultValue="60"
            className="admin-input"
            required
          />
        </div>
      </div>
      {/* Audit console 2026-09-02 — la CRÉATION n'offrait ni la verticale ni
          la langue, que l'ÉDITION (`RssDetailV2`) porte pourtant : il fallait
          créer puis rouvrir la fiche pour les renseigner. Mêmes options, mêmes
          valeurs par défaut (transversal, « fr ») que l'action serveur. */}
      <div className="admin-filters-grid">
        <div className="admin-field">
          <label htmlFor="verticale" className="admin-label">
            Verticale
          </label>
          <select id="verticale" name="verticale" className="admin-input" defaultValue="">
            {RSS_VERTICALE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
        <div className="admin-field">
          <label htmlFor="language" className="admin-label">
            Langue
          </label>
          <input
            id="language"
            name="language"
            required
            minLength={2}
            maxLength={5}
            className="admin-input"
            defaultValue={RSS_LANGUAGE_DEFAULT}
            placeholder={RSS_LANGUAGE_DEFAULT}
          />
        </div>
      </div>
      <div className="admin-field">
        <label className="admin-label">
          <input type="checkbox" name="autoPublish" /> Publication auto
        </label>
        <p className="admin-meta">
          Ne publie rien seule : la mise en ligne d&apos;une actualité dépend du réglage général des
          actualités (publication automatique), de la note minimale et de l&apos;autorisation de
          publier sans relecture. Sinon, l&apos;article attend en relecture.
        </p>
      </div>
      <div className="admin-field">
        <label className="admin-label">
          <input type="checkbox" name="enabled" defaultChecked /> Source active
        </label>
      </div>
      {error && (
        <div className="mt-[var(--space-admin-4)]">
          <AdminFormError message={error} onDismiss={() => setError(null)} />
        </div>
      )}
      <div className="admin-filters-actions">
        <button type="submit" className="admin-button" disabled={isPending} aria-busy={isPending}>
          {isPending ? "Ajout en cours…" : "Ajouter"}
        </button>
      </div>
    </form>
  );
}
