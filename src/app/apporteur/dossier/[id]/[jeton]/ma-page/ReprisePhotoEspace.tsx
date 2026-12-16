// « Photo reprise de votre espace » : composant sans état. Propose la photo déjà déposée dans l'espace, avec deux choix
// (garder / changer). Sans reprise à proposer, il rend seulement le champ de dépôt (`children`). Avec « garder »
// coché, le dépôt est masqué par CSS (`:has`) ; sans CSS, il reste visible et un fichier choisi l'emporte.

import type { ReactNode } from "react";

import {
  CHAMP_PHOTO_ESPACE,
  CHOIX_GARDER_PHOTO_ESPACE,
} from "@/features/apporteurs-reseau/page-equipe-photo-espace";

const T = {
  titre: "Photo reprise de votre espace",
  garder: "Garder cette photo",
  changer: "Changer de photo",
  alt: "Votre photo déjà déposée dans votre espace",
} as const;

export function ReprisePhotoEspace({
  id,
  jeton,
  proposee,
  children,
}: {
  id: string;
  jeton: string;
  /** Décidé par le serveur (page) : pas de photo au brouillon ni sur la fiche, photo d'espace présente. */
  proposee: boolean;
  children: ReactNode;
}) {
  if (!proposee) return <>{children}</>;
  return (
    <div className="group mt-4">
      <p className="text-[18px] font-semibold">{T.titre}</p>
      {/* eslint-disable-next-line @next/next/no-img-element -- aperçu servi par une route protégée, no-store */}
      <img
        src={`/apporteur/dossier/${encodeURIComponent(id)}/${encodeURIComponent(jeton)}/ma-page/photo-espace`}
        alt={T.alt}
        className="border-border mt-2 h-40 w-40 rounded-2xl border object-cover"
      />
      <fieldset className="mt-3 grid gap-1">
        <legend className="sr-only">{T.titre}</legend>
        <label className="flex min-h-[48px] items-center gap-3 text-[18px] font-semibold">
          <input
            type="radio"
            name={CHAMP_PHOTO_ESPACE}
            value={CHOIX_GARDER_PHOTO_ESPACE}
            defaultChecked
            className="size-6"
          />
          {T.garder}
        </label>
        <label className="flex min-h-[48px] items-center gap-3 text-[18px] font-semibold">
          <input type="radio" name={CHAMP_PHOTO_ESPACE} value="changer" className="size-6" />
          {T.changer}
        </label>
      </fieldset>
      <div className="group-has-[input[value=garder]:checked]:hidden">{children}</div>
    </div>
  );
}
