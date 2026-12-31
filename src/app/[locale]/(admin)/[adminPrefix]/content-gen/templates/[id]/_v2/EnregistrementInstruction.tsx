"use client";
// use-client: affiche le refus de l'enregistrement sans effacer la saisie.

import { useActionState, type ComponentProps } from "react";
import { TemplateForm } from "@/components/admin/content-gen/TemplateForm";
import { useEnvoiSansEffacement } from "@/components/admin/useEnvoiSansEffacement";
import type { ResultatAction } from "@/server/actions/content-gen/_roles";

interface Props {
  readonly initial: ComponentProps<typeof TemplateForm>["initial"];
  readonly action: (etat: ResultatAction, fd: FormData) => Promise<ResultatAction>;
}

export function EnregistrementInstruction({ initial, action }: Props): React.ReactElement {
  const [etat, envoyer] = useActionState(action, { ok: true });
  const { ref, onSubmit } = useEnvoiSansEffacement(envoyer, etat);

  return (
    <TemplateForm
      {...(initial ? { initial } : {})}
      action={envoyer}
      formRef={ref}
      onSubmit={onSubmit}
      errorSlot={
        etat.ok ? null : (
          <p role="alert" className="admin-alert admin-alert-error">
            {etat.message}
          </p>
        )
      }
    />
  );
}
