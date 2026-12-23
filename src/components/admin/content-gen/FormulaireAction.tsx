"use client";
// use-client: soumission par onSubmit + transition pour afficher l'erreur d'une action serveur
// SANS vider le formulaire (React 19 réinitialise un <form action> à la fin de l'action).

import { useRef, useState, useTransition } from "react";
import type { ReactNode } from "react";
import { AdminFormError } from "@/components/admin/ui/AdminFormError";

type Resultat =
  | { readonly ok: true; readonly message?: string }
  | { readonly ok: false; readonly message: string };

interface Props {
  /** Action serveur : renvoie `{ ok:false, message }` pour un refus (jamais d'erreur levée attendue). */
  action: (formData: FormData) => Promise<Resultat | void>;
  children: ReactNode;
  className?: string;
  /** Message affiché après un succès (sinon rien). */
  messageSucces?: string;
  /** Affiche le `message` renvoyé par l'action en cas de succès, à la place de `messageSucces`. */
  afficherMessageRetour?: boolean;
}

function estRedirection(err: unknown): boolean {
  return (
    err != null &&
    typeof err === "object" &&
    "digest" in err &&
    typeof (err as { digest: unknown }).digest === "string" &&
    (err as { digest: string }).digest.startsWith("NEXT_REDIRECT")
  );
}

/**
 * <form> qui appelle une action serveur et affiche son refus (`ok:false`) en français,
 * en conservant la saisie. Une erreur levée (réseau, session) est aussi affichée.
 */
export function FormulaireAction({
  action,
  children,
  className,
  messageSucces,
  afficherMessageRetour,
}: Props): React.ReactElement {
  const [erreur, setErreur] = useState<string | null>(null);
  // Texte affiché après un succès (`null` : rien).
  const [succes, setSucces] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  // Garde synchrone : deux clics rapprochés partent avant le rendu qui désactive le fieldset.
  const envoiEnVol = useRef(false);

  function soumettre(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (envoiEnVol.current) return;
    envoiEnVol.current = true;
    const fd = new FormData(e.currentTarget);
    setErreur(null);
    setSucces(null);
    demarrer(async () => {
      try {
        const r = await action(fd);
        if (r && !r.ok) setErreur(r.message);
        else setSucces((afficherMessageRetour && r?.message) || messageSucces || null);
      } catch (err: unknown) {
        if (estRedirection(err)) throw err;
        setErreur("L'opération a échoué. Réessayez ; votre saisie est conservée.");
      } finally {
        envoiEnVol.current = false;
      }
    });
  }

  return (
    <form onSubmit={soumettre} className={className} aria-busy={enCours}>
      {erreur && (
        <div className="mb-[var(--space-admin-3)]">
          <AdminFormError message={erreur} onDismiss={() => setErreur(null)} />
        </div>
      )}
      {succes && (
        <p role="status" className="admin-meta-small mb-[var(--space-admin-3)]">
          {succes}
        </p>
      )}
      <fieldset disabled={enCours} className="contents">
        {children}
      </fieldset>
    </form>
  );
}
