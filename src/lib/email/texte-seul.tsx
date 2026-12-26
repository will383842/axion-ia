/**
 * Contenu réservé à la version TEXTE BRUT d'un e-mail, invisible dans la version HTML.
 *
 * Le texte brut est tiré du HTML : deux cases de tableau ou deux boutons qui se suivent y sont soudés
 * (« Heure11:00Durée45 minutes »). Ce bloc pose le séparateur manquant (« : », retour à la ligne) sans
 * rien changer à l'affichage. `mso-hide` : Outlook pour Windows.
 *
 * Module sans `next`, `@/env` ni Prisma : il s'exécute dans le worker.
 */
import type { CSSProperties, ReactElement, ReactNode } from "react";

const CACHE = { display: "none", msoHide: "all" } as CSSProperties;

export function TexteSeul({ children }: { children: ReactNode }): ReactElement {
  return (
    <span aria-hidden="true" style={CACHE}>
      {children}
    </span>
  );
}

/** Retour à la ligne du texte brut seulement. */
export function LigneTexteSeul(): ReactElement {
  return (
    <TexteSeul>
      <br />
    </TexteSeul>
  );
}
