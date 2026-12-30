import type { ReactNode } from "react";

import { Icone, type NomIcone } from "../icones";
import { BoutonPrincipal } from "./BoutonPrincipal";

/** État vide : un dessin, une phrase, une action, sur fond pêche. Serveur. */
export function EtatVide({
  icone,
  dessin,
  phrase,
  action,
}: {
  icone: NomIcone;
  /** Un dessin de `dessins.tsx`, à la place de l'icône. */
  dessin?: ReactNode;
  phrase: string;
  action?: { href: string; libelle: string };
}) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-2xl bg-[var(--color-pep-peche)] px-6 py-10 text-center">
      {dessin ?? (
        <span className="bg-paper text-terracotta-deep flex size-20 items-center justify-center rounded-full">
          <Icone nom={icone} taille={44} />
        </span>
      )}
      <p className="text-ink max-w-[32ch] text-[20px] leading-relaxed font-bold">{phrase}</p>
      {action ? <BoutonPrincipal href={action.href}>{action.libelle}</BoutonPrincipal> : null}
    </div>
  );
}
