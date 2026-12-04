// Un lien qui ne s'ouvre PAS dans la vue administrateur (document, page hors menu) :
// du texte simple, suivi d'une mention. Jamais de <a> : un document de l'espace porte
// le jeton de l'apporteur, qui ne doit apparaître nulle part (plan ACCES-ESPACE, lot 2).

import { TEXTES_CONSOLE } from "../textes-espace";

export function LienInerte({ texte }: { texte: string }): React.JSX.Element {
  return (
    <span data-lien-inerte="">
      {texte} {TEXTES_CONSOLE.lienInerte}
    </span>
  );
}
