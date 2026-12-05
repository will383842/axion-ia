"use client";
// use-client: repli si l'image ne charge pas, confirmation et appel de l'action « Retirer la photo ».

// La photo de la page équipe, telle que la console peut la voir (route admin, jamais en cache), avec son
// étiquette. « Retirer la photo » la retire de l'affichage : aucun fichier ni aucune donnée n'est supprimé.

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { retirerPhotoApporteurAction } from "@/server/actions/equipe/apporteur-fiche-equipe";

const ETIQUETTE = { a_valider: "À valider", validee: "Validée", a_refaire: "Refusée" } as const;

export function PhotoPageEquipe({
  membreId,
  apporteurId,
  etat,
}: {
  membreId: string;
  apporteurId: string;
  etat: keyof typeof ETIQUETTE;
}) {
  const router = useRouter();
  const [enCours, demarrer] = useTransition();
  const [casse, setCasse] = useState(false);
  const [confirme, setConfirme] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const retirer = () =>
    demarrer(async () => {
      try {
        const r = await retirerPhotoApporteurAction({ apporteurId });
        if (r.ok) router.refresh();
        else setErreur(r.erreur);
      } catch {
        setErreur("Le retrait n'a pas pu être enregistré. Réessayez.");
      }
    });

  return (
    <div className="my-2 flex flex-col items-start gap-[var(--space-admin-2)]">
      {casse ? (
        <p>Cette photo n&apos;a pas pu être chargée.</p>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- route admin protégée, no-store : pas d'optimiseur
        <img
          src={`/api/admin/equipe/photo/${membreId}`}
          alt="Photo de la page équipe"
          width={96}
          height={96}
          decoding="async"
          onError={() => setCasse(true)}
          className="rounded-full border border-[color:var(--color-admin-border)] object-cover"
          style={{ width: 96, height: 96 }}
        />
      )}
      <span data-etiquette-photo className="font-semibold">
        {ETIQUETTE[etat]}
      </span>
      {confirme ? (
        <div role="group" aria-label="Confirmer le retrait de la photo" className="space-y-2">
          <p>
            La photo n&apos;apparaîtra plus, ni ici ni sur la page publique. Aucun fichier
            n&apos;est supprimé et aucune donnée n&apos;est effacée.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="admin-button-secondary"
              disabled={enCours}
              onClick={retirer}
            >
              Oui, retirer de l&apos;affichage
            </button>
            <button
              type="button"
              className="admin-button-secondary"
              disabled={enCours}
              onClick={() => setConfirme(false)}
            >
              Annuler
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="admin-button-secondary" onClick={() => setConfirme(true)}>
          Retirer la photo
        </button>
      )}
      {erreur ? <p role="alert">{erreur}</p> : null}
    </div>
  );
}
