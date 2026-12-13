// L'état d'une pièce, en TEXTE, à la place du dépôt (plan ACCES-ESPACE, lot 3). Composant
// serveur, aucun élément interactif : ni champ, ni bouton, ni lien. Le nom du fichier
// n'est pas affiché (le texte de l'état suffit).

import { ActionReservee } from "./ActionReservee";
import { TEXTES_VUES_CONSOLE as T } from "./textes-vues-console";

export interface PieceEtatProps {
  libelle: string;
  piece: { statut: "deposee" | "conforme" | "a_retransmettre" } | null;
  /** Le motif déjà traduit en français (pièce à renvoyer). */
  motifLibelle: string | null;
}

export function PieceEtat({ libelle, piece, motifLibelle }: PieceEtatProps): React.JSX.Element {
  const etat =
    piece === null
      ? T.pieceAbsente
      : piece.statut === "conforme"
        ? T.pieceVerifiee
        : piece.statut === "a_retransmettre"
          ? T.pieceARenvoyer(motifLibelle ?? "")
          : T.pieceDeposee;
  return (
    <li data-piece-etat="" className="bg-paper border-border rounded-2xl border p-4">
      <p className="text-[17px] font-bold">{libelle}</p>
      <p className="text-fg-soft mt-1 text-[16px]">{etat}</p>
      <ActionReservee libelle={T.deposer(libelle)} />
    </li>
  );
}
