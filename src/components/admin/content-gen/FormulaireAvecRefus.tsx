"use client";
// use-client: useActionState affiche le refus renvoyé par l'action (Next masque le texte d'une erreur levée).

import { useActionState, useEffect, useRef } from "react";
import type { ReactNode } from "react";

import type { ResultatAction } from "@/server/actions/content-gen/_roles";

interface Props {
  readonly action: (etat: ResultatAction | null, form: FormData) => Promise<ResultatAction | null>;
  readonly className?: string;
  readonly ariaLabelledBy?: string;
  /** Question posée avant l'envoi ; sans réponse positive, rien n'est envoyé. */
  readonly confirmation?: string;
  readonly children: ReactNode;
}

/** Formulaire dont l'action RENVOIE `{ ok:false, message }` : le message s'affiche dans le formulaire. */
export function FormulaireAvecRefus({
  action,
  className,
  ariaLabelledBy,
  confirmation,
  children,
}: Props): React.ReactElement {
  const formRef = useRef<HTMLFormElement>(null);
  const saisie = useRef<FormData | null>(null);
  const [etat, envoyer] = useActionState(
    async (precedent: ResultatAction | null, form: FormData) => {
      saisie.current = form;
      return action(precedent, form);
    },
    null,
  );

  // React vide le formulaire après chaque action : après un refus, on remet la saisie (elle devient
  // la valeur par défaut, donc le prochain vidage la rend aussi).
  useEffect(() => {
    const form = formRef.current;
    const valeurs = saisie.current;
    if (!form || !valeurs || !etat || etat.ok) return;
    for (const el of Array.from(form.elements)) {
      if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) {
        if (el instanceof HTMLSelectElement && el.name) {
          const v = valeurs.get(el.name);
          if (typeof v === "string") {
            for (const o of Array.from(el.options)) o.defaultSelected = o.value === v;
            el.value = v;
          }
        }
        continue;
      }
      if (!el.name || el.type === "file" || el.type === "password") continue;
      const v = valeurs.get(el.name);
      if (el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio")) {
        el.defaultChecked = el.checked = valeurs.getAll(el.name).includes(el.value);
      } else if (typeof v === "string") {
        el.defaultValue = v;
        el.value = v;
      }
    }
  }, [etat]);

  return (
    <form
      ref={formRef}
      action={envoyer}
      className={className}
      aria-labelledby={ariaLabelledBy}
      onSubmit={(e) => {
        if (confirmation && !window.confirm(confirmation)) e.preventDefault();
      }}
    >
      {children}
      {etat && !etat.ok ? (
        <p role="alert" className="admin-meta-block">
          {etat.message}
        </p>
      ) : null}
      {etat?.ok && etat.message ? (
        <p role="status" className="admin-meta-block">
          {etat.message}
        </p>
      ) : null}
    </form>
  );
}
