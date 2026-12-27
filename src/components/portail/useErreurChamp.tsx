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
 * - `alerte(classes)` : le message, à sa place habituelle.
 */
export function useErreurChamp() {
  const [enCours, demarrer] = useTransition();
  const [erreur, setErreur] = useState<[message: string, champ?: string | undefined] | []>([]);
  const id = useId();

  useEffect(() => {
    // `enCours` en dépendance : pendant l'envoi les champs sont désactivés, le focus repart quand ils se rouvrent.
    // Un groupe ne prend pas le focus : on va à son premier choix actif.
    const lie = `[aria-describedby="${id}"]`;
    document.querySelector<HTMLElement>(`:is(input,button):is(${lie},${lie} *):enabled`)?.focus();
  }, [erreur, enCours, id]);

  return [
    enCours,
    demarrer,
    (...suivante: typeof erreur) => setErreur(suivante),
    (...cles: string[]) =>
      cles.includes(erreur[1]!)
        ? { "aria-invalid": true, "aria-describedby": id, onInput: () => setErreur([]) }
        : undefined,
    (classes: string) =>
      erreur[0] && (
        <p id={id} role="alert" className={classes}>
          {erreur[0]}
        </p>
      ),
  ] as const;
}
