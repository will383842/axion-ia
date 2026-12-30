"use client";
// use-client: repli si l'image ne charge pas, confirmation et appel de l'action « Retirer la photo ».

// La photo de la page équipe, telle que la console peut la voir (route admin, jamais en cache), avec son
// étiquette. « Retirer la photo » est le même geste que « Photos des apporteurs » : motif obligatoire,
// historique gardé, photo mise à l'écart sans rien effacer.

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { retirerPhotoApporteurAction } from "@/server/actions/equipe/apporteur-fiche-equipe";

const ETIQUETTE = { a_valider: "À valider", validee: "Validée", a_refaire: "Refusée" } as const;

export function PhotoPageEquipe({
  membreId,
  apporteurId,
  etat,
  photoVue,
  motifs,
}: {
  membreId: string;
  apporteurId: string;
  etat: keyof typeof ETIQUETTE;
  photoVue: string;
  motifs: readonly { code: string; libelle: string }[];
}) {
  const router = useRouter();
  const [enCours, demarrer] = useTransition();
  const [casse, setCasse] = useState(false);
  const [confirme, setConfirme] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [motif, setMotif] = useState("");

  const retirer = () =>
    demarrer(async () => {
      try {
        const r = await retirerPhotoApporteurAction({ apporteurId, motif, photoVue });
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
            La photo n&apos;apparaîtra plus, ni ici ni sur la page publique. Elle est mise à
            l&apos;écart, rien n&apos;est effacé. L&apos;accord de la personne est gardé. Aucun
            e-mail ne part.
          </p>
          <label className="block">
            Motif
            <select
              value={motif}
              onChange={(e) => setMotif(e.target.value)}
              className="mt-1 block min-h-[44px] w-full max-w-xs border p-2"
            >
              <option value="" disabled>
                Choisir un motif
              </option>
              {motifs.map((m) => (
                <option key={m.code} value={m.code}>
                  {m.libelle}
                </option>
              ))}
            </select>
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="admin-button-secondary"
              disabled={enCours || motif === ""}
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
