import type { ReactNode } from "react";
import { CSS_HUB } from "./hub-maquette-css";
import { SpriteHub } from "./Sprite";

/**
 * Enveloppe du hub fidèle à la maquette validée (décision de Will du 08/12/2026) : feuille de style cadrée sous
 * `.hubm`, rendue en ligne par le serveur (un import CSS ferait entrer du JavaScript client dans le chunk de la
 * page, mesuré sur la petite fiche de la carte) ; sprite ; classe de cadrage. Aucun JavaScript côté navigateur.
 */
export function HubShell({ children, type }: { children: ReactNode; type?: string }) {
  return (
    <div className="hubm" data-hub-type={type}>
      <style>{CSS_HUB}</style>
      <SpriteHub />
      {children}
    </div>
  );
}
