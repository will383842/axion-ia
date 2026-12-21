import type { ReactNode } from "react";
import { CorpsJeton2027 } from "./CorpsJeton";

/** États terminaux d'une invitation (invalide, utilisée, révoquée, expirée) et merci : texte seul, sans formulaire. */
export function CorpsEtatJeton2027({
  etiquette,
  titre,
  texte,
  merci,
  children,
}: {
  etiquette: string;
  titre: string;
  texte: string;
  /** Vrai = « Merci pour votre avis ». */
  merci: boolean;
  children?: ReactNode;
}) {
  return (
    <CorpsJeton2027
      etiquette={etiquette}
      titre={merci ? { avant: "Merci pour ", accent: "votre avis" } : titre}
      intro={texte}
    >
      {children}
    </CorpsJeton2027>
  );
}
