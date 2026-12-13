"use client";
// use-client: panneau flottant en position fixe (getBoundingClientRect, écouteurs fenêtre).
//
// Le message de la candidature, dans la liste : un résumé d'une ligne et, au clic, un
// panneau complet. Le wrapper `overflow-x-auto` du tableau rognerait un panneau absolu :
// il est donc en position FIXE, calculée sur le résumé (comme le menu ⋯), s'ouvre vers le
// haut quand le bas de l'écran manque de place, et se ferme au défilement, au
// redimensionnement, sur Échap et sur un clic à l'extérieur.

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

interface Props {
  readonly extrait: string;
  /** Nom affiché dans le libellé accessible. */
  readonly nom: string;
  /** Lien de la fiche : l'extrait est plafonné à 300 caractères, la fiche a le texte entier. */
  readonly fiche: string;
}

const PETIT = "text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]";
const HAUTEUR_PANNEAU = 220;

export function MessageCandidat({ extrait, nom, fiche }: Props): React.ReactElement {
  const [ouvert, setOuvert] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number; haut: boolean }>({
    top: 0,
    left: 0,
    haut: false,
  });
  const racine = useRef<HTMLDivElement>(null);
  const declencheur = useRef<HTMLButtonElement>(null);
  const fermer = useCallback((): void => setOuvert(false), []);

  function basculer(): void {
    if (ouvert) {
      fermer();
      return;
    }
    const r = declencheur.current?.getBoundingClientRect();
    if (r) {
      const haut = window.innerHeight - r.bottom < HAUTEUR_PANNEAU && r.top > HAUTEUR_PANNEAU;
      setPosition({
        top: haut ? r.top - 4 : r.bottom + 4,
        left: Math.max(8, Math.min(r.left, window.innerWidth - 8 - 448)),
        haut,
      });
    }
    setOuvert(true);
  }

  useEffect(() => {
    if (!ouvert) return;
    const surClic = (e: MouseEvent): void => {
      if (racine.current && !racine.current.contains(e.target as Node)) fermer();
    };
    const surTouche = (e: KeyboardEvent): void => {
      if (e.key === "Escape") {
        fermer();
        declencheur.current?.focus();
      }
    };
    document.addEventListener("mousedown", surClic);
    document.addEventListener("keydown", surTouche);
    window.addEventListener("scroll", fermer, true);
    window.addEventListener("resize", fermer);
    return () => {
      document.removeEventListener("mousedown", surClic);
      document.removeEventListener("keydown", surTouche);
      window.removeEventListener("scroll", fermer, true);
      window.removeEventListener("resize", fermer);
    };
  }, [ouvert, fermer]);

  return (
    <div ref={racine} className="relative">
      <button
        ref={declencheur}
        type="button"
        className={`${PETIT} block max-w-[28ch] cursor-pointer truncate text-left`}
        aria-label={`Message de ${nom}`}
        aria-expanded={ouvert}
        onClick={basculer}
      >
        {extrait}
      </button>
      {ouvert ? (
        <div
          role="dialog"
          aria-label={`Message de ${nom}`}
          className="fixed z-50 w-[28rem] max-w-[calc(100vw-1rem)] rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] p-[var(--space-admin-3)] text-[length:var(--text-admin-sm)] shadow-lg"
          style={{
            left: position.left,
            top: position.top,
            transform: position.haut ? "translateY(-100%)" : undefined,
          }}
        >
          <p className="whitespace-pre-wrap">{extrait}</p>
          <Link
            href={fiche}
            className="admin-link mt-[var(--space-admin-2)] inline-block text-[length:var(--text-admin-xs)]"
          >
            Voir la fiche
          </Link>
        </div>
      ) : null}
    </div>
  );
}
