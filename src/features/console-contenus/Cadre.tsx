// Cadre d'une page de la console contenus : menu à gauche + zone de contenu.
// Chaque page le rend avec SON entrée active (le layout ne connaît pas l'adresse courante).
// Le layout pose déjà le <main> de la coquille publique ; la zone de contenu est donc un <div>.

import "server-only";
import type { ReactNode } from "react";
import { Menu } from "./Menu";
import { compterMenu } from "./compteurs";
import type { PageConsole } from "./liens";

export async function Cadre({
  adminPrefix,
  actif,
  children,
}: {
  adminPrefix: string;
  actif: PageConsole;
  children: ReactNode;
}) {
  const compteurs = await compterMenu();
  return (
    <>
      <Menu adminPrefix={adminPrefix} actif={actif} compteurs={compteurs} />
      <div className="cc-main">{children}</div>
    </>
  );
}
