"use client";
// use-client: formulaire de re-demande d'accès avec état local (input email + submit async).

/**
 * Formulaire self-service de re-demande d'un lien d'accès à l'espace stagiaire.
 * Anti-énumération : le message de succès est TOUJOURS le même (l'action ne
 * révèle jamais si l'email correspond à un stagiaire).
 */

import { useState } from "react";
import { demanderAccesPortailAction } from "@/server/actions/qualiopi/portail";

/** Au montage, le clavier suit le contenu qui remplace le bouton activé. Référence stable : jamais rappelée ensuite. */
const prendreLeFocus = (element: HTMLElement | null): void => element?.focus();

/** `v2027` : après l'envoi, un bouton « Saisir une autre adresse ». Même action, même message pour toute adresse. */
export function DemanderAccesForm({ v2027 = false }: { v2027?: boolean } = {}) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "loading" | "done" | "retour">("idle");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (state === "loading") return;
    setState("loading");
    try {
      await demanderAccesPortailAction({ email });
    } catch {
      // fail-soft : on affiche le même message générique
    }
    setState("done");
  }

  if (state === "done") {
    return (
      <div
        role="status"
        {...(v2027 ? { ref: prendreLeFocus, tabIndex: -1 } : {})}
        className="border-success bg-sage-soft rounded-lg border px-6 py-6 text-center"
      >
        <p className="text-fg text-sm font-semibold">Demande enregistrée</p>
        <p className="text-fg-soft mt-2 text-sm">
          Si un espace est associé à cette adresse, un e-mail contenant votre lien d&apos;accès
          vient d&apos;être envoyé. Pensez à vérifier vos indésirables.
        </p>
        <p className="text-fg-soft mt-2 text-sm">
          Rien reçu après quelques minutes ? Réessayez dans un quart d&apos;heure.
        </p>
        {v2027 ? (
          <button
            type="button"
            className="btn s mt-4"
            onClick={() => {
              setEmail("");
              setState("retour");
            }}
          >
            Saisir une autre adresse
          </button>
        ) : null}
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div>
        <label htmlFor="portail-email" className="text-fg-soft mb-1 block text-sm font-medium">
          Votre adresse e-mail
        </label>
        <input
          ref={state === "retour" ? prendreLeFocus : null}
          id="portail-email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="prenom.nom@exemple.fr"
          className="border-border-field focus:border-terracotta focus:ring-terracotta w-full rounded-lg border px-3 py-2 text-sm outline-none focus:ring-1"
        />
      </div>
      <button
        type="submit"
        disabled={state === "loading"}
        className="bg-terracotta hover:bg-terracotta-deep w-full rounded-lg px-4 py-2 text-sm font-semibold text-white transition disabled:opacity-60"
      >
        {state === "loading" ? "Envoi…" : "Recevoir mon lien d'accès"}
      </button>
    </form>
  );
}
