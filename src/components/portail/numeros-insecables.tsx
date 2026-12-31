import type { ReactNode } from "react";

/** « AXI-DEV-2026-014 », « AXI-DOC-2026-009 » : un numéro de pièce, avec ses traits d'union. */
const NUMERO_DE_PIECE = /([A-Z]{2,}(?:-[A-Z]+)*-\d{4}-\d{2,})/g;

/**
 * Le texte, à l'identique, avec chaque numéro de pièce gardé sur une seule ligne : un navigateur
 * coupe après un trait d'union, et « AXI-DEV- / 2026-014 » ne se relit pas.
 */
export function numerosInsecables(texte: string): ReactNode {
  const morceaux = texte.split(NUMERO_DE_PIECE);
  if (morceaux.length === 1) return texte;
  // Le motif est capturant : les numéros sont aux rangs impairs.
  return morceaux.map((morceau, i) =>
    i % 2 === 1 ? (
      <span key={i} className="whitespace-nowrap">
        {morceau}
      </span>
    ) : (
      morceau
    ),
  );
}
