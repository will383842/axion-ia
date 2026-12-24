// Note de 1 à 5 étoiles — composant SANS JavaScript (radios natifs, CSS seul).
// Accessible au clavier (flèches dans le groupe), annoncé par les lecteurs d'écran
// (« 4 étoiles sur 5 »), focus visible. Sert le formulaire spontané ET les pages à jeton.
//
// Astuce : les radios sont rangés de 5 à 1 puis affichés à l'envers (`flex-row-reverse`).
// `input:checked ~ label` colore alors l'étoile choisie ET toutes celles de valeur plus basse.

import { Fragment } from "react";

const LABEL = "text-fg mb-1.5 block text-sm font-medium";

export function NoteEtoiles({
  desactive = false,
  valeur,
}: {
  desactive?: boolean;
  /** Note déjà choisie, rendue après un refus du serveur. */
  valeur?: string | undefined;
}) {
  return (
    <fieldset className="min-w-0 space-y-1.5">
      <legend className={LABEL}>Votre note *</legend>
      <div className="[&>input:checked~label]:text-terracotta [&>input:focus-visible+label]:ring-terracotta/50 [&>label:hover]:text-terracotta [&>label:hover~label]:text-terracotta flex flex-row-reverse justify-end gap-1">
        {[5, 4, 3, 2, 1].map((n) => (
          <Fragment key={n}>
            <input
              type="radio"
              id={`note-${n}`}
              name="rating"
              value={n}
              defaultChecked={valeur === String(n)}
              required
              disabled={desactive}
              className="sr-only"
            />
            <label
              htmlFor={`note-${n}`}
              className="text-border-strong flex h-11 w-11 cursor-pointer items-center justify-center rounded-md text-4xl leading-none ring-2 ring-transparent transition-colors"
            >
              <span aria-hidden="true">★</span>
              <span className="sr-only">
                {n} étoile{n > 1 ? "s" : ""} sur 5
              </span>
            </label>
          </Fragment>
        ))}
      </div>
    </fieldset>
  );
}
