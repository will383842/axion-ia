"use client";
// use-client: la file d'attente des messages (sonner) ne vit que dans le navigateur.

import { Toaster, toast } from "sonner";

import "./console-toaster.css";

/** Durée d'un message de réussite ou d'information. Une erreur reste jusqu'à sa fermeture. */
export const DUREE_MESSAGE_MS = 6000;

// sonner n'a qu'une durée par coquille : sans ceci, une erreur disparaîtrait avec la même durée
// qu'une réussite. `toast` est un objet partagé, donc la règle vaut pour tous les écrans. La marque
// évite d'envelopper l'enveloppe quand le module est rejoué (rechargement à chaud).
const MARQUE = Symbol.for("axion.console.erreur-gardee");
const erreurDeSonner = toast.error as typeof toast.error & { [MARQUE]?: true };
if (!erreurDeSonner[MARQUE]) {
  const erreurGardee: typeof erreurDeSonner = (message, options) =>
    erreurDeSonner(message, {
      duration: Number.POSITIVE_INFINITY,
      // Une erreur reste affichée : la même, répétée, remplace la précédente au lieu de s'empiler.
      ...(typeof message === "string" ? { id: `erreur:${message}` } : {}),
      ...options,
    });
  erreurGardee[MARQUE] = true;
  toast.error = erreurGardee;
}

/**
 * Le seul point d'affichage des messages `toast()` de la console. Monté dans la coquille connectée,
 * à l'intérieur de `.admin-layout-v2` (jetons de couleur). Habillage : `console-toaster.css`.
 */
export function ConsoleToaster() {
  return (
    <Toaster
      position="top-right"
      // Sous la barre du haut : le bas de l'écran reste libre pour les boutons d'action.
      offset={{ top: "calc(var(--admin-topbar-h) + 12px)", right: 16 }}
      mobileOffset={{ top: "calc(var(--admin-topbar-h) + 8px)", left: 12, right: 12 }}
      duration={DUREE_MESSAGE_MS}
      closeButton
      containerAriaLabel="Notifications"
      toastOptions={{ closeButtonAriaLabel: "Fermer" }}
    />
  );
}
