"use client";
// use-client: useActionState affiche le refus renvoyé par l'action (Next masque le texte d'une erreur levée).

import { useActionState } from "react";
import type { ReactNode } from "react";

import type { ResultatAction } from "@/server/actions/content-gen/_roles";

interface Props {
  readonly action: (etat: ResultatAction | null, form: FormData) => Promise<ResultatAction | null>;
  readonly className?: string;
  readonly ariaLabelledBy?: string;
  readonly children: ReactNode;
}

/** Formulaire dont l'action RENVOIE `{ ok:false, message }` : le message s'affiche dans le formulaire. */
export function FormulaireAvecRefus({
  action,
  className,
  ariaLabelledBy,
  children,
}: Props): React.ReactElement {
  const [etat, envoyer] = useActionState(action, null);
  return (
    <form action={envoyer} className={className} aria-labelledby={ariaLabelledBy}>
      {children}
      {etat && !etat.ok ? (
        <p role="alert" className="admin-meta-block">
          {etat.message}
        </p>
      ) : null}
    </form>
  );
}
