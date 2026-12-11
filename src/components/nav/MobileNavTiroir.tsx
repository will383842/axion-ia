"use client";
// use-client: Sheet (Radix Dialog) needs portals + focus trap + animation
// states. Chargé À LA DEMANDE par `MobileNav` (dynamic, ssr:false) : ni Radix
// Dialog ni le Sheet n'entrent dans le First Load JS des pages publiques.

import { useEffect, useRef } from "react";
import { Sheet, SheetContent, SheetTitle, SheetDescription } from "@/components/ui/sheet";

interface MobileNavTiroirProps {
  children: React.ReactNode;
  nomMarque: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Bouton ☰ : reçoit le focus à la fermeture (il n'est plus le déclencheur Radix). */
  declencheur: React.RefObject<HTMLButtonElement | null>;
}

/**
 * Tiroir mobile (contenu chargé au premier clic) = Radix Sheet (côté droit). Radix fournit : piège à focus, Échap,
 * fermeture au clic sur le fond, `aria-modal`, retour du focus au bouton ☰ à la
 * fermeture, et `aria-expanded` sur le déclencheur.
 *
 * Refonte en-tête/pied du 2026-11-11 : on y ajoute `inert` sur le FOND (tous les
 * enfants de `<body>` sauf le portail du tiroir). Radix pose déjà `aria-hidden`
 * sur ces nœuds ; `inert` les retire aussi de la recherche dans la page et de toute
 * interaction, y compris pour les technologies d'assistance qui ignorent
 * `aria-hidden`. Il est retiré AVANT que Radix rende le focus au bouton ☰ : un
 * bouton encore `inert` ne pourrait pas le recevoir.
 */
export default function MobileNavTiroir({
  children,
  nomMarque,
  open,
  onOpenChange,
  declencheur,
}: MobileNavTiroirProps) {
  const contenu = useRef<HTMLDivElement>(null);
  // Le portail Radix se monte un rendu APRÈS le passage de `open` à vrai : un
  // `useEffect([open])` ne trouverait pas encore le tiroir (mesuré au navigateur,
  // 2026-11-11 : zéro nœud rendu inerte). On s'accroche donc aux rappels de Radix :
  // `onOpenAutoFocus` (le tiroir est monté) et `onCloseAutoFocus` (appelé AVANT que
  // Radix rende le focus au bouton ☰, qui ne doit plus être inerte à ce moment-là).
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
  // Filets : fermeture sans rappel (navigation) et démontage du composant.
  useEffect(() => {
    if (!open) libererFond();
  }, [open]);
  useEffect(() => libererFond, []);

  // Fermeture automatique du drawer dès qu'on sélectionne un lien : les enfants
  // (liens) sont rendus côté serveur → impossible d'y brancher un onClick
  // individuel. On capte le clic par délégation (bubbling) sur le contenu du
  // Sheet : tout clic issu d'un `<a>` (souris ou clavier via Enter) referme le
  // drawer. Corrige « le menu reste ouvert après un clic » (Will 2026-07-10).
  const closeOnLinkClick = (e: React.MouseEvent<HTMLElement>) => {
    if ((e.target as HTMLElement).closest("a")) onOpenChange(false);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        ref={contenu}
        side="right"
        onClick={closeOnLinkClick}
        onOpenAutoFocus={rendreFondInerte}
        onCloseAutoFocus={(e) => {
          libererFond();
          // Plus de SheetTrigger : on rend le focus au bouton ☰ nous-mêmes.
          e.preventDefault();
          declencheur.current?.focus();
        }}
        className="bg-bg flex w-full max-w-sm flex-col gap-0 overflow-hidden border-l-0 p-0 sm:max-w-sm"
      >
        <SheetTitle className="sr-only">Menu</SheetTitle>
        <SheetDescription className="sr-only">{`${nomMarque}.com navigation`}</SheetDescription>
        {/* Bandeau de marque — `pr-14` réserve la place du bouton fermeture (X)
            positionné en absolu par SheetContent en haut à droite. */}
        <div className="flex min-h-16 items-center px-4 pr-14">
          <span
            className="text-fg text-xl leading-none font-medium tracking-tight"
            style={{ fontFamily: "var(--font-serif)" }}
          >
            Axion
            <span aria-hidden="true" className="text-fg/70 mx-0.5">
              -
            </span>
            <span className="text-terracotta italic" style={{ fontFamily: "var(--font-serif)" }}>
              IA
            </span>
            <span
              className="text-fg-soft text-[0.55em] font-semibold tracking-normal"
              style={{ fontFamily: "var(--font-sans)" }}
            >
              .com
            </span>
          </span>
        </div>
        {/* Corps scrollable */}
        <div className="flex-1 overflow-y-auto px-4 pb-8">{children}</div>
      </SheetContent>
    </Sheet>
  );
}
