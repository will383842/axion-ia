"use client";
// use-client: état ouvert/fermé, focus et page courante dans le navigateur.

import { useEffect, useRef, type ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Ico } from "./NavSprite";

interface MobileNavTiroirProps {
  children: ReactNode;
  pied: ReactNode;
  logo: ReactNode;
  nomMarque: string;
  fermer: string;
  fermerAria: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Bouton « Menu » : reçoit le focus à la fermeture (il n'est plus le déclencheur Radix). */
  declencheur: React.RefObject<HTMLButtonElement | null>;
}

/**
 * Menu téléphone / tablette (chargé au premier clic) = Radix Dialog. Radix fournit : piège à focus (Tab et
 * Maj+Tab bouclent dans le menu), Échap, fermeture au clic sur le fond, `aria-modal`.
 *
 * Mise en page de la maquette validée (09/12/2026) : plein écran sous 768 px, volet de 420 px à droite
 * au-delà ; barre orange avec le logo et « Fermer » exactement à la place de « Menu » ; corps défilant ;
 * pied fixe (« Réserver un appel » au pouce, zone de sécurité iPhone).
 *
 * On y ajoute `inert` sur le FOND (tous les enfants de `<body>` sauf le portail du menu). Radix pose déjà
 * `aria-hidden` ; `inert` retire aussi le fond de la recherche dans la page et de toute interaction. Il est
 * retiré AVANT que le focus soit rendu au bouton « Menu » : un bouton encore `inert` ne pourrait pas le recevoir.
 */
export default function MobileNavTiroir({
  children,
  pied,
  logo,
  nomMarque,
  fermer,
  fermerAria,
  open,
  onOpenChange,
  declencheur,
}: MobileNavTiroirProps) {
  const contenu = useRef<HTMLDivElement>(null);
  const fondInerte = useRef<HTMLElement[]>([]);
  const libererFond = () => {
    for (const el of fondInerte.current) el.removeAttribute("inert");
    fondInerte.current = [];
  };
  const rendreFondInerte = () => {
    const tiroir = contenu.current;
    if (!tiroir) return;
    libererFond();
    fondInerte.current = Array.from(document.body.children).filter(
      (el): el is HTMLElement =>
        el instanceof HTMLElement && !el.contains(tiroir) && !el.hasAttribute("inert"),
    );
    for (const el of fondInerte.current) el.setAttribute("inert", "");
  };
  useEffect(() => {
    if (!open) libererFond();
  }, [open]);
  useEffect(() => libererFond, []);

  const fermerAuClicSurLien = (e: React.MouseEvent<HTMLElement>) => {
    if ((e.target as HTMLElement).closest("a")) onOpenChange(false);
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="nv-scrim" />
        <Dialog.Content
          ref={contenu}
          className="nv-drawer"
          onClick={fermerAuClicSurLien}
          onOpenAutoFocus={(e) => {
            rendreFondInerte();
            // Le focus part sur « Fermer » (premier élément de la barre du menu), comme dans la maquette.
            e.preventDefault();
            contenu.current?.querySelector<HTMLElement>(".nv-d-close")?.focus();
          }}
          onCloseAutoFocus={(e) => {
            libererFond();
            e.preventDefault();
            declencheur.current?.focus();
          }}
        >
          <Dialog.Title className="nv-sr">Menu</Dialog.Title>
          <Dialog.Description className="nv-sr">{`${nomMarque} navigation`}</Dialog.Description>
          <div className="nv-d-top">
            {logo}
            <Dialog.Close className="nv-d-close" aria-label={fermerAria}>
              <Ico n="x" zone="nv" />
              <span className="nv-w" aria-hidden="true">
                {fermer}
              </span>
            </Dialog.Close>
          </div>
          <div className="nv-d-body">{children}</div>
          <div className="nv-d-foot">{pied}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
