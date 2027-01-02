// Le règlement publié, à l'écran : le début de chaque paragraphe en gras. AFFICHAGE SEUL : le texte, ses retours
// à la ligne et son empreinte ne changent pas. Serveur.

import { Fragment } from "react";

/** Les premiers mots d'un paragraphe, jusqu'aux deux-points (compris) ou à la première virgule ou point. */
const DEBUT = /^(?!- )[^\n,.:]{1,60}?(?: ?:|(?=[,.]))/;

export function ReglementTexte({ texte }: { texte: string }): React.JSX.Element {
  // Les séparateurs sont gardés tels quels (rangs impairs).
  return (
    <>
      {texte.split(/(\n\s*\n)/).map((bloc, i) => {
        const debut = i % 2 === 0 ? DEBUT.exec(bloc)?.[0] : undefined;
        return debut ? (
          <Fragment key={i}>
            <strong>{debut}</strong>
            {bloc.slice(debut.length)}
          </Fragment>
        ) : (
          bloc
        );
      })}
    </>
  );
}
