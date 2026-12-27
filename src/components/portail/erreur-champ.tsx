"use client";
// use-client: état d'erreur et focus partagés par les formulaires du portail.
import { useEffect, useId, useState, useTransition } from "react";

/**
 * Erreurs des formulaires du portail : le message, relié au champ fautif, et le focus sur ce champ.
 *
 * · `montrer(texte, champ)` : sans `champ` (réseau, serveur), aucun champ n'est marqué ;
 * · `{...lier(champ)}` sur le champ, ou sur le `fieldset` d'un groupe de choix (focus : premier choix actif) ;
 * · `alerte(classes, champ)` : le message, à côté de son champ ; sans `champ`, les erreurs générales ;
 * · `envoyer(tache)` : efface l'erreur, lance l'envoi ; un appel qui n'aboutit pas s'affiche en erreur générale.
 */
export function useErreurChamp() {
  const id = useId();
  const [erreur, setErreur] = useState<{ texte: string; champ?: string | undefined } | null>(null);
  const [enCours, demarrer] = useTransition();
  const effacer = () => setErreur(null);
  const montrer = (texte: string, champ?: string) => setErreur({ texte, champ });

  // `enCours` : le champ est désactivé pendant l'envoi, il ne prend le focus qu'à la fin.
  useEffect(() => {
    const c = document.querySelector<HTMLElement>(`[aria-describedby="${id}"]`);
    (c?.querySelector<HTMLElement>(":enabled") ?? c)?.focus();
  }, [erreur, enCours, id]);

  return {
    enCours,
    effacer,
    montrer,
    lier: (champ: string) =>
      erreur?.champ === champ
        ? { "aria-invalid": true, "aria-describedby": id, onInput: effacer }
        : {},
    alerte: (className: string, champ?: string) =>
      erreur && erreur.champ === champ ? (
        <p role="alert" id={id} className={className}>
          {erreur.texte}
        </p>
      ) : null,
    envoyer(tache: () => Promise<void>) {
      effacer();
      demarrer(() =>
        tache().catch(() => montrer("Envoi impossible. Vérifiez votre connexion et réessayez.")),
      );
    },
  };
}

export type LierErreur = ReturnType<typeof useErreurChamp>["lier"];
export type AlerteErreur = ReturnType<typeof useErreurChamp>["alerte"];
