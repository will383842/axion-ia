/** Le cadre commun des aperçus : une image, dont la légende propre à la page est le texte alternatif. */
import type { ReactNode } from "react";

export interface ProprietesApercu {
  /** L'`id` de la légende posée sous la figure. Sans objet en `compact` (le montage est tout entier caché). */
  idLegende?: string;
  /** Même dessin, les textes remplacés par des barres (sauf la marque). */
  compact?: boolean;
}

export function Apercu({
  genre,
  idLegende,
  compact = false,
  children,
}: ProprietesApercu & { genre: "espace" | "page" | "carte"; children: ReactNode }) {
  return (
    <figure
      className={["aa-ap", `aa-ap--${genre}`, ...(compact ? ["aa-ap--compact"] : [])].join(" ")}
      {...(compact ? {} : { role: "img", "aria-labelledby": idLegende })}
    >
      <div className="aa-ap-cadre" aria-hidden="true">
        {children}
      </div>
    </figure>
  );
}

/** Un texte, ou sa barre grise en `compact`. */
export function mot(compact: boolean, texte: ReactNode): ReactNode {
  return compact ? <span className="aa-ap-barre" /> : texte;
}
