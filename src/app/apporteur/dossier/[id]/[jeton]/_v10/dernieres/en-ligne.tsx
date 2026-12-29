import type { ReactNode } from "react";

/** Le gras `**…**` d'une ligne de résumé, sans jamais afficher les étoiles. */
export function enLigne(texte: string): ReactNode[] {
  return texte.split(/(\*\*[^*]+\*\*)/g).map((m, i) =>
    m.startsWith("**") && m.endsWith("**") ? (
      <strong key={i} className="font-bold">
        {m.slice(2, -2)}
      </strong>
    ) : (
      m
    ),
  );
}
