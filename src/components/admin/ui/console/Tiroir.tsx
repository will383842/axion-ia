"use client";
// use-client: <dialog> modal (showModal) piloté par l'état `ouvert`, Échap et clic sur le fond.
import { X } from "lucide-react";
import { useEffect, useId, useRef } from "react";

/**
 * Panneau latéral (à droite sur ordinateur, en bas au téléphone). Se ferme par la croix, Échap ou
 * un clic sur le fond. Le contenu (formulaires, gestes) est fourni par l'appelant.
 */
export function Tiroir({
  titre,
  ouvert,
  fermer,
  children,
}: {
  titre: React.ReactNode;
  ouvert: boolean;
  fermer: () => void;
  children: React.ReactNode;
}): React.ReactElement {
  const ref = useRef<HTMLDialogElement>(null);
  const idTitre = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (ouvert && !d.open) d.showModal();
    if (!ouvert && d.open) d.close();
  }, [ouvert]);
  return (
    // Le clic sur le fond est un raccourci de souris ; au clavier, Échap (onCancel) et la croix.
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events
    <dialog
      ref={ref}
      className="console-tiroir"
      aria-labelledby={idTitre}
      onCancel={(e) => {
        // Annuler le choix d'un fichier émet aussi `cancel`, qui remonte jusqu'ici.
        if (e.target !== ref.current) return;
        e.preventDefault();
        fermer();
      }}
      onClose={(e) => {
        // Un tiroir ouvert depuis celui-ci qui se ferme : React fait remonter son `close`.
        if (e.target === ref.current && ouvert) fermer();
      }}
      onClick={(e) => {
        if (e.target === ref.current) fermer();
      }}
    >
      <div className="flex max-h-[inherit] flex-col sm:h-full">
        <header className="flex items-center gap-3 border-b border-[color:var(--cd-trait)] bg-white px-5 py-3">
          <h2 id={idTitre} className="flex flex-1 items-center gap-3">
            {titre}
          </h2>
          <button
            type="button"
            onClick={fermer}
            aria-label="Fermer"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-[color:var(--cd-sable)]"
          >
            <X size={22} aria-hidden="true" />
          </button>
        </header>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
      </div>
    </dialog>
  );
}
