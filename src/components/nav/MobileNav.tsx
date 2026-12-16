"use client";
// use-client: état ouvert/fermé + chargement du tiroir au premier clic.

import { useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Menu } from "lucide-react";
import { useTranslations } from "next-intl";

interface MobileNavProps {
  children: React.ReactNode;
  /** Nom de la marque, fourni par le serveur (évite d'importer `@/lib/brand` → `@/env`). */
  nomMarque: string;
}

// Le tiroir (Radix Dialog + Sheet) n'est téléchargé qu'au premier clic sur ☰,
// ou dès que le pointeur / le focus s'approche du bouton (préchauffage).
const chargerTiroir = () => import("./MobileNavTiroir");
const MobileNavTiroir = dynamic(chargerTiroir, { ssr: false });

/**
 * Bouton ☰ + tiroir mobile. Le bouton reste dans le bundle initial (léger) ; le
 * tiroir — Radix Sheet : piège à focus, Échap, `aria-modal`, `inert` sur le fond —
 * est chargé à la demande. Voir `MobileNavTiroir` pour le détail d'accessibilité.
 */
export function MobileNav({ children, nomMarque }: MobileNavProps) {
  const t = useTranslations("common");
  const [open, setOpen] = useState(false);
  const [demande, setDemande] = useState(false);
  const bouton = useRef<HTMLButtonElement>(null);

  return (
    <>
      {/* Aucune classe de visibilité ici : c'est le conteneur `nav:hidden` du
          Header qui décide. Un `xl:hidden` posé sur ce bouton le cachait dès
          1280 px alors que la nav horizontale n'apparaissait qu'à 1440 : entre
          les deux, l'en-tête n'affichait plus que le logo (2026-10-16). */}
      <button
        ref={bouton}
        type="button"
        aria-label={t("openMenu")}
        aria-haspopup="dialog"
        aria-expanded={open}
        data-state={open ? "open" : "closed"}
        onPointerEnter={() => void chargerTiroir()}
        onFocus={() => void chargerTiroir()}
        onClick={() => {
          setDemande(true);
          setOpen(true);
        }}
        // Posé sur la barre TERRACOTTA : contour et icône ivoire (`mocha-fg` sur
        // terracotta : 5,24:1) ; le tiroir qu'il ouvre reste clair.
        className="border-mocha-fg text-mocha-fg hover:bg-terracotta-deep focus-visible:ring-mocha-fg focus-visible:ring-offset-terracotta inline-flex h-11 w-11 items-center justify-center rounded-full border transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
      >
        <Menu className="h-5 w-5" aria-hidden="true" />
      </button>
      {demande ? (
        <MobileNavTiroir
          nomMarque={nomMarque}
          open={open}
          onOpenChange={setOpen}
          declencheur={bouton}
        >
          {children}
        </MobileNavTiroir>
      ) : null}
    </>
  );
}
