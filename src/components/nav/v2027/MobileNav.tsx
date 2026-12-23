"use client";
// use-client: état ouvert/fermé, focus et page courante dans le navigateur.

import { useRef, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { Ico } from "./NavSprite";

interface MobileNavProps {
  /** Corps du menu : recherche, carte « Journée IA », entrées (rendus par le serveur). */
  children: ReactNode;
  /** Pied du menu : « Nous écrire », « Réserver un appel » fixe en bas, micro-ligne. */
  pied: ReactNode;
  /** Logo de la barre du menu (même place que dans la barre du site). */
  logo: ReactNode;
  /** « Menu » / « Fermer », fournis par le serveur (aucun import de messages ici). */
  libelles: {
    menu: string;
    fermer: string;
    ouvrirAria: string;
    fermerAria: string;
    /** Description du dialogue pour les lecteurs d'écran, dans la langue de la page. */
    description: string;
  };
}

const chargerTiroir = () => import("./MobileNavTiroir");
const MobileNavTiroir = dynamic(chargerTiroir, { ssr: false });

/**
 * Bouton « Menu » + menu téléphone. Le bouton reste dans le bundle initial (léger) ; le menu — Radix Dialog :
 * piège à focus, Échap, `aria-modal`, `inert` sur le fond — est chargé à la demande. Aucun JavaScript
 * supplémentaire au chargement de la page. Voir `MobileNavTiroir` pour le détail d'accessibilité.
 */
export function MobileNav({ children, pied, logo, libelles }: MobileNavProps) {
  const [open, setOpen] = useState(false);
  const [demande, setDemande] = useState(false);
  const bouton = useRef<HTMLButtonElement>(null);

  return (
    <>
      <button
        ref={bouton}
        type="button"
        aria-label={libelles.ouvrirAria}
        aria-haspopup="dialog"
        aria-expanded={open}
        data-state={open ? "open" : "closed"}
        onPointerEnter={() => void chargerTiroir()}
        onFocus={() => void chargerTiroir()}
        onClick={() => {
          setDemande(true);
          setOpen(true);
        }}
        className="nv-m-menu"
      >
        <Ico n="menu" zone="nv" />
        <span className="nv-w" aria-hidden="true">
          {libelles.menu}
        </span>
      </button>
      {demande ? (
        <MobileNavTiroir
          open={open}
          onOpenChange={setOpen}
          declencheur={bouton}
          logo={logo}
          pied={pied}
          fermer={libelles.fermer}
          fermerAria={libelles.fermerAria}
          description={libelles.description}
        >
          {children}
        </MobileNavTiroir>
      ) : null}
    </>
  );
}
