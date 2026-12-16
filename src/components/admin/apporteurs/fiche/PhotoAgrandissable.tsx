"use client";
// use-client: ouverture/fermeture de la fenêtre, focus et touche Échap (état local).

// Vignette de la photo de l'apporteur, qui s'agrandit au clic dans une fenêtre par-dessus la page.
// Réutilise la même URL protégée (admin) que la vignette : aucune route nouvelle.

import { useEffect, useRef, useState, type KeyboardEvent } from "react";

export function PhotoAgrandissable({
  src,
  prenom,
  alt,
  taille,
}: {
  src: string;
  prenom: string;
  alt: string;
  taille: number;
}) {
  const [ouverte, setOuverte] = useState(false);
  const vignette = useRef<HTMLButtonElement>(null);
  const fermer = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (ouverte) fermer.current?.focus();
  }, [ouverte]);

  const fermerEtRendreLeFocus = () => {
    setOuverte(false);
    vignette.current?.focus();
  };

  return (
    <>
      <button
        ref={vignette}
        type="button"
        aria-label={`Agrandir la photo de ${prenom}`}
        aria-haspopup="dialog"
        onClick={() => setOuverte(true)}
        className="cursor-zoom-in rounded-full"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- pièce protégée, no-store : pas d'optimiseur d'images */}
        <img
          src={src}
          alt={alt}
          width={taille}
          height={taille}
          decoding="async"
          className="rounded-full border border-[color:var(--color-admin-border)] object-cover"
          style={{ width: taille, height: taille }}
        />
      </button>
      {ouverte ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Photo de ${prenom}`}
          data-testid="fond-photo"
          className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-black/70 p-4"
          onKeyDown={(e: KeyboardEvent) => {
            if (e.key === "Escape") fermerEtRendreLeFocus();
            // Un seul élément focalisable : le focus reste dans la fenêtre modale.
            if (e.key === "Tab") e.preventDefault();
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) fermerEtRendreLeFocus();
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- pièce protégée, no-store */}
          <img src={src} alt={alt} className="max-h-[80vh] max-w-full rounded object-contain" />
          <button
            ref={fermer}
            type="button"
            className="admin-button-secondary"
            onClick={fermerEtRendreLeFocus}
          >
            Fermer
          </button>
        </div>
      ) : null}
    </>
  );
}
