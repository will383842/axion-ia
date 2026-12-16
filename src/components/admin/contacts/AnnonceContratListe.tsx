"use client";
// use-client: écoute l'événement émis par « Envoyer le contrat » sur une ligne.

// Confirmation d'envoi au niveau de la LISTE des candidats apporteurs.
//
// Après un envoi réussi, `router.refresh()` peut changer la ligne d'onglet : la
// ligne (et son dialogue) disparaît, et avec elle le message « Dossier ouvert.
// Lien envoyé. ». Cette zone vit hors des lignes : elle est toujours dans le DOM
// (zone `role="status"` présente avant l'annonce, donc lue par les lecteurs
// d'écran) et garde le dernier message jusqu'à ce qu'on le ferme.

import { useEffect, useState } from "react";

const EVENEMENT = "axion:contrat-envoye";

/** Appelé par la ligne après un envoi réussi. */
export function annoncerContratEnvoye(message: string, nom: string): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(EVENEMENT, { detail: { message, nom } }));
}

export function AnnonceContratListe(): React.ReactElement {
  const [annonce, setAnnonce] = useState<{ message: string; nom: string } | null>(null);

  useEffect(() => {
    const ecouter = (e: Event): void => {
      const d = (e as CustomEvent<{ message: string; nom: string }>).detail;
      if (d) setAnnonce(d);
    };
    window.addEventListener(EVENEMENT, ecouter);
    return () => window.removeEventListener(EVENEMENT, ecouter);
  }, []);

  return (
    <div role="status" data-testid="annonce-contrat-liste">
      {annonce ? (
        <p className="mb-[var(--space-admin-3)] flex flex-wrap items-center gap-[var(--space-admin-3)] text-[color:var(--color-admin-success)]">
          <span>
            {annonce.nom} : {annonce.message}
          </span>
          <button type="button" className="admin-button-secondary" onClick={() => setAnnonce(null)}>
            Fermer le message
          </button>
        </p>
      ) : null}
    </div>
  );
}
