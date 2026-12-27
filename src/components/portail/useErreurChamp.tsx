"use client";
// use-client: état d'envoi et d'erreur des formulaires du portail, focus sur le champ fautif.
import { useEffect, useId, useState, useTransition } from "react";

/**
 * L'envoi et l'erreur des sept formulaires du portail, avec le message relié à son champ.
 *
 * - `signaler(message, champ)` : `champ` est la clé du champ fautif, ou la raison du refus rendue par le serveur.
 *   Sans clé, ou avec une clé qu'aucun champ ne porte (réseau, serveur, lien expiré), aucun champ n'est marqué.
 *   Sans argument : l'erreur s'efface.
 * - `lier(...cles)` : à étaler sur le champ, ou sur le groupe (`fieldset`, `role="group"`) d'un choix.
 *   `data-erreur` : la feuille du portail répète le message sous les notes, le vrai message étant trop bas pour être vu.
 * - `alerte(classes)` : le message, à sa place habituelle.
 */
export function useErreurChamp() {
  const [enCours, demarrer] = useTransition();
  const [erreur, setErreur] = useState<{ message: string; champ: string | undefined } | null>(null);
  const id = useId();

  useEffect(() => {
    // Pendant l'envoi les champs sont désactivés : le focus attend qu'ils soient de nouveau actifs.
    if (erreur === null || enCours) return;
    const champ = document.querySelector<HTMLElement>(`[aria-describedby="${id}"]`);
    // Un groupe ne prend pas le focus : on va à son premier choix.
    (champ?.querySelector<HTMLElement>("input:enabled,button:enabled") ?? champ)?.focus();
  }, [erreur, enCours, id]);

  const signaler = (message?: string, champ?: string): void =>
    setErreur(message === undefined ? null : { message, champ });

  return {
    enCours,
    demarrer,
    signaler,
    lier: (...cles: string[]) =>
      erreur?.champ !== undefined && cles.includes(erreur.champ)
        ? {
            "aria-invalid": true,
            "aria-describedby": id,
            "data-erreur": erreur.message,
            onInput: () => setErreur(null),
          }
        : undefined,
    alerte: (classes: string) =>
      erreur && (
        <p id={id} role="alert" className={classes}>
          {erreur.message}
        </p>
      ),
  };
}
