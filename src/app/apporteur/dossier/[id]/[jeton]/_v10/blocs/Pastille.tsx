import { Icone, type NomIcone } from "../icones";

export type TonPastille = "vert" | "safran" | "brique" | "neutre";

/** Une pastille d'état du style B : couleur, icône facultative ET un mot. Serveur. */
export function Pastille({
  mot,
  ton = "neutre",
  icone,
}: {
  mot: string;
  ton?: TonPastille;
  icone?: NomIcone;
}) {
  return (
    <span className="sb-pastille" data-ton={ton}>
      {icone ? <Icone nom={icone} taille={20} /> : null}
      {mot}
    </span>
  );
}
