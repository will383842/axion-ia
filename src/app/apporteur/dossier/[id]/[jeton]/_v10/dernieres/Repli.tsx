// Un long texte replié (maquettes jugées : « Lire le texte complet »). Sans script : un `<details>`.
import type { ReactNode } from "react";

import { Icone } from "../icones";

export function Repli({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <details className="sb-repli group">
      <summary>
        <Icone nom="fiche" taille={22} />
        <span className="min-w-0 flex-1">{titre}</span>
        <span aria-hidden="true" className="sb-repli-signe group-open:rotate-180">
          ▾
        </span>
      </summary>
      <div className="sb-repli-corps">{children}</div>
    </details>
  );
}
