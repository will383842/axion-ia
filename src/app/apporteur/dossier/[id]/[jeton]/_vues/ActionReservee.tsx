// Encart INERTE qui remplace un bouton ou un formulaire de l'apporteur dans la vue
// administrateur (plan ACCES-ESPACE-APPORTEUR, lot 2). Composant SERVEUR : aucun
// élément interactif (ni bouton, ni lien, ni champ, ni formulaire), donc rien à cliquer.

import { TEXTES_CONSOLE } from "../textes-espace";

export function ActionReservee({ libelle }: { libelle: string }): React.JSX.Element {
  return (
    <div
      data-action-reservee=""
      className="border-border bg-paper text-fg my-3 rounded-xl border-2 border-dashed p-4 text-[15px]"
    >
      <p>{TEXTES_CONSOLE.actionReservee(libelle)}</p>
    </div>
  );
}
