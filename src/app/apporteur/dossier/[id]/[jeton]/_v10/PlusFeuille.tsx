"use client";
// use-client: ouvre et ferme la feuille « Plus » (dialog natif) : état local, aucun accès serveur.

// La feuille « Plus » de la barre du bas (téléphone). Seul JavaScript client du cadre, borné : ouvrir et fermer un
// <dialog> natif, et rendre le bouton « retour » du téléphone à la feuille (pushState à l'ouverture, fermeture au
// popstate), pour qu'un retour referme la feuille au lieu de quitter la page. Le contenu (liens, déconnexion) est
// rendu par le serveur et passé en children : aucune donnée de personne n'entre ici.

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

type Props = {
  libelle: string;
  titre: string;
  fermer: string;
  /** Les classes de la case, calculées par le cadre (même gabarit que les quatre autres). */
  classeCase: string;
  actif: boolean;
  /** Le dessin de la case, rendu par le serveur : importé ici, tout `icones.ts` partirait dans chaque page. */
  dessin: ReactNode;
  children: ReactNode;
};

export function PlusFeuille(props: Props) {
  const { libelle, titre, fermer, classeCase, actif, dessin, children } = props;
  const feuille = useRef<HTMLDialogElement>(null);
  const [ouverte, setOuverte] = useState(false);
  const empilee = useRef(false);
  // Faux dans le HTML du serveur, vrai dès l'hydratation : sans JavaScript, « Plus » reste un <details> qui s'ouvre.
  const pret = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  const ouvrir = useCallback(() => {
    const d = feuille.current;
    if (!d || d.open) return;
    d.showModal();
    setOuverte(true);
    try {
      window.history.pushState({ plus: true }, "", window.location.href);
      empilee.current = true;
    } catch {
      empilee.current = false;
    }
  }, []);

  // Fermeture voulue (bouton, Échap, fond) : on dépile l'entrée d'historique que l'ouverture a posée.
  const fermerFeuille = useCallback(() => {
    const d = feuille.current;
    if (d?.open) d.close();
  }, []);

  useEffect(() => {
    const d = feuille.current;
    if (!d) return;
    const surFermeture = () => {
      setOuverte(false);
      if (empilee.current) {
        empilee.current = false;
        try {
          window.history.back();
        } catch {
          /* historique indisponible : la feuille est déjà fermée */
        }
      }
    };
    // Retour du téléphone : l'entrée est déjà dépilée par le navigateur, on referme sans history.back().
    const surRetour = () => {
      if (d.open) {
        empilee.current = false;
        d.close();
      }
    };
    d.addEventListener("close", surFermeture);
    window.addEventListener("popstate", surRetour);
    return () => {
      d.removeEventListener("close", surFermeture);
      window.removeEventListener("popstate", surRetour);
    };
  }, [pret]);

  const icone = (
    <>
      <span
        className={`flex h-8 w-14 items-center justify-center rounded-full max-[239px]:w-10 ${actif ? "bg-terracotta-soft text-terracotta-deep" : ""}`}
      >
        {dessin}
      </span>
      <span className="text-center leading-tight">{libelle}</span>
    </>
  );

  if (!pret)
    return (
      <details className="relative">
        <summary
          aria-current={actif ? "page" : undefined}
          className={`${classeCase} h-full cursor-pointer list-none [&::-webkit-details-marker]:hidden`}
        >
          {icone}
        </summary>
        <div className="bg-paper text-fg border-border absolute right-0 bottom-full max-h-[70dvh] w-64 max-w-[calc(100vw-1rem)] overflow-y-auto rounded-t-2xl border p-4">
          {children}
        </div>
      </details>
    );

  return (
    <>
      <button
        type="button"
        onClick={ouvrir}
        aria-haspopup="dialog"
        aria-expanded={ouverte}
        aria-current={actif ? "page" : undefined}
        className={`${classeCase} cursor-pointer`}
      >
        {icone}
      </button>
      {/* Clic sur le fond : fermeture. Le clavier ferme déjà par Échap (natif) et par le bouton « Fermer ». */}
      {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events */}
      <dialog
        ref={feuille}
        aria-labelledby="plus-titre"
        onClick={(e) => {
          if (e.target === feuille.current) fermerFeuille();
        }}
        className="bg-paper text-fg fixed inset-x-0 top-auto bottom-0 m-0 max-h-[85dvh] w-full max-w-none overflow-y-auto rounded-t-[28px] p-4 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop:bg-[color-mix(in_srgb,var(--color-mocha)_45%,transparent)]"
      >
        {/* `sb-tete` : le vrai Fraunces italique de la charte, jamais un romain penché et grossi. */}
        <div className="sb-tete flex items-center justify-between">
          <h2 id="plus-titre" className="text-[28px]">
            <em data-accent="">{titre}</em>
          </h2>
          <button
            type="button"
            onClick={fermerFeuille}
            className="flex min-h-[48px] cursor-pointer items-center px-3 text-[18px] font-semibold"
          >
            {fermer}
          </button>
        </div>
        <div className="mt-2">{children}</div>
      </dialog>
    </>
  );
}
