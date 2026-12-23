// La liste « Ce qui part avec cet e-mail » : composant d'affichage pur (aucun état, aucun effet),
// chargé à la demande par l'aperçu pour ne rien ajouter au poids de la fiche.

import type { PiecesApercu } from "@/features/apporteurs-reseau/pieces-apercu";

/** La liste « Ce qui part avec cet e-mail » : chaque pièce, sa taille, et un repère rouge si elle manque. */
export function PiecesQuiPartent({ pieces }: { pieces: PiecesApercu }) {
  return (
    <section className="flex flex-col gap-[var(--space-admin-2)] rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] p-[var(--space-admin-3)]">
      <h3 className="font-semibold">Ce qui part avec cet e-mail</h3>
      {pieces.pieces.length === 0 ? <p>Aucune pièce jointe.</p> : null}
      <ul>
        {pieces.pieces.map((p) => (
          <li
            key={p.fichier}
            className={
              p.etat === "partira"
                ? ""
                : "font-semibold text-[color:var(--color-admin-destructive)]"
            }
          >
            {p.etat === "partira" ? "✓ " : "✗ "}
            {p.nom} <small>{p.detail}</small>
            {p.precision ? <small> {p.precision}</small> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

export default PiecesQuiPartent;
