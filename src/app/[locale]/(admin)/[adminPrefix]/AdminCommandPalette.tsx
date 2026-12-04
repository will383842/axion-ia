"use client";
// use-client: raccourcis Cmd+K / Ctrl+K + chargement à la demande de la palette.
//
// Palette de commandes admin : navigation rapide + actions globales.
// Trigger : `Cmd+K` (Mac) / `Ctrl+K` (Windows/Linux).
//
// Ce fichier ne porte que le bouton et le raccourci. La palette elle-même
// (cmdk + `buildAdminNav` + icônes + recherche serveur) vit dans
// `AdminCommandPaletteDialog`, téléchargée au premier raccourci ou clic : elle
// n'alourdit plus la mise en page de la console. Le contenu de la palette suit
// `buildAdminNav` sans filtrer `parent` (cf. le test de la boîte de réception).

import dynamic from "next/dynamic";
import { useEffect, useState, useSyncExternalStore } from "react";

const chargerPalette = () => import("./AdminCommandPaletteDialog");
const Palette = dynamic(chargerPalette, { ssr: false });

export function AdminCommandPalette({ adminPrefix }: { adminPrefix: string }) {
  const [open, setOpen] = useState(false);
  const [demande, setDemande] = useState(false);

  // Raccourci global Cmd+K / Ctrl+K : le premier appui déclenche le chargement.
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setDemande(true);
        setOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  /**
   * 🔴 LE BOUTON ANNONÇAIT « ⌘K » À TOUT LE MONDE, y compris sous Windows — où
   * cette touche n'existe pas. La console s'utilise depuis un poste Windows :
   * le seul raccourci affiché était donc le seul qui ne marche pas ici, alors
   * que le gestionnaire de touches accepte bien `ctrlKey` (l. 115).
   *
   * Le serveur ignore la plateforme du visiteur : trancher au rendu produirait
   * une différence d'hydratation. `useSyncExternalStore` sert exactement à ça —
   * un instantané serveur (« Ctrl K », le bon défaut ici) et un instantané
   * client lu après montage. Un `useEffect` qui appellerait `setState` ferait
   * le même travail en deux rendus, ce que `react-hooks/set-state-in-effect`
   * refuse à juste titre.
   */
  const raccourci = useSyncExternalStore(
    () => () => {},
    () => (/Mac|iPhone|iPad/i.test(navigator.userAgent) ? "Cmd K" : "Ctrl K"),
    () => "Ctrl K",
  );

  return (
    <>
      <button
        type="button"
        className="admin-cmdk-trigger"
        onClick={() => {
          setDemande(true);
          setOpen(true);
        }}
        onPointerEnter={() => void chargerPalette()}
        aria-label={`Ouvrir la palette de commandes (${raccourci})`}
        title={`Ouvrir la palette de commandes — ${raccourci}`}
      >
        <span aria-hidden="true">{raccourci}</span>
      </button>
      {demande ? <Palette adminPrefix={adminPrefix} open={open} onOpenChange={setOpen} /> : null}
    </>
  );
}
