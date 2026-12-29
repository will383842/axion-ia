// Le texte d'un avenant facultatif déjà accepté, pour le relire. Serveur.

import { ContratLisible } from "./ContratLisible";

export function TexteAccepte({ titre, texte }: { titre: string; texte: string }) {
  return (
    <div
      tabIndex={0}
      role="region"
      aria-label={titre}
      data-texte-accepte=""
      className="bg-paper border-border focus-visible:outline-terracotta mt-6 max-h-[70vh] overflow-y-auto rounded-2xl border p-4 break-words focus-visible:outline-2"
    >
      <ContratLisible texte={texte} />
    </div>
  );
}
