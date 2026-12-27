// use-client: attente du bouton (useFormStatus) et focus rendu à la réponse ; seul îlot du bloc « Vérifier ».
"use client";

import { useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";

import { TEXTES_VERIFIER as T } from "./textes-verifier";

/**
 * Sans JavaScript, c'est un bouton d'envoi ordinaire et l'ancre de l'adresse amène à la réponse.
 * Avec, l'envoi ne recharge pas la page : le focus resterait sur `body`, on le pose sur la réponse,
 * à l'affichage d'une réponse et à la fin de chaque envoi (même deux fois la même réponse).
 */
export function BoutonVerifier({ repondu }: { repondu: boolean }) {
  const { pending } = useFormStatus();
  const envoyait = useRef(false);
  useEffect(() => {
    if (pending) {
      envoyait.current = true;
      return;
    }
    if (!envoyait.current && !repondu) return;
    envoyait.current = false;
    document.getElementById("verifier-reponse")?.focus();
  }, [pending, repondu]);
  return (
    <button
      type="submit"
      aria-describedby="verifier-attente"
      // `aria-disabled` et non `disabled` : un bouton désactivé perd le focus.
      aria-disabled={pending || undefined}
      onClick={(e) => {
        if (pending) e.preventDefault();
      }}
      className="bg-terracotta-deep text-paper focus-visible:outline-terracotta min-h-[48px] w-full rounded-xl px-5 text-[18px] font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid aria-disabled:opacity-70 min-[500px]:w-auto"
    >
      {pending ? T.enCours : T.bouton}
    </button>
  );
}
