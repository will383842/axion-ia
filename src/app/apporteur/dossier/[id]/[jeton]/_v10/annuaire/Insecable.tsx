// « Axion-IA.com » porte un trait d'union : un navigateur peut le couper en fin de ligne. On l'interdit.
import { Fragment } from "react";

const MARQUE = "Axion-IA.com";

export function Insecable({ texte }: { texte: string }) {
  return texte.split(MARQUE).map((partie, i) => (
    <Fragment key={i}>
      {i > 0 ? <span className="whitespace-nowrap">{MARQUE}</span> : null}
      {partie}
    </Fragment>
  ));
}
