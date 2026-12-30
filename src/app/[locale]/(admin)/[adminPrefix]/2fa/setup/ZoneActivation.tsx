"use client";
// use-client: l'état de l'activation vit ici. Au succès la page est rendue à
// nouveau (cookie de session réécrit) : les codes de secours doivent rester.

import { createContext, useActionState, useContext } from "react";
import { setup2FAConfirmAction, type Setup2FAConfirmState } from "@/features/admin-auth/actions";
import { CodesSecours } from "./CodesSecours";

const initialState: Setup2FAConfirmState = { ok: false, error: "" };

type Activation = {
  state: Setup2FAConfirmState;
  formAction: (formData: FormData) => void;
  pending: boolean;
};

const Contexte = createContext<Activation | null>(null);

export function useActivation(): Activation {
  const activation = useContext(Contexte);
  if (!activation) throw new Error("ZoneActivation absente");
  return activation;
}

export function ZoneActivation({ children }: { children: React.ReactNode }) {
  const [state, formAction, pending] = useActionState(setup2FAConfirmAction, initialState);
  if (state.ok) {
    return (
      <>
        <p role="status" aria-live="polite" className="admin-alert admin-alert-success">
          2FA activée avec succès. Vous serez requis(e) à chaque connexion.
        </p>
        <CodesSecours codes={state.codes} />
      </>
    );
  }
  return <Contexte value={{ state, formAction, pending }}>{children}</Contexte>;
}
