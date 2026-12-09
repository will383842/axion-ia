import type { ContenuFiche } from "@/lib/equipe";
import { SectionFiche } from "./visuels/SectionFiche";
import type { EnteteProp } from "./BlocsTransformation";

/** Constats de terrain : la première citation en grand, les autres en grille, sur fond foncé. */
export function CitationsTerrain({
  donnees,
  entete,
  auteur,
  id = "constats",
}: {
  donnees: NonNullable<ContenuFiche["citations"]>;
  entete?: EnteteProp;
  /** Prénom seul pour un collaborateur ; nom complet pour Williams Jullin. */
  auteur: string;
  id?: string;
}) {
  const [premiere, ...autres] = donnees.items;
  if (!premiere) return null;
  return (
    <SectionFiche
      id={id}
      ton="noir"
      entete={entete ?? { surTitre: "Sur le terrain", question: donnees.titre }}
    >
      <div className="tg">
        <blockquote className="aff rv">
          <span className="gm" aria-hidden="true" />
          <p>«&nbsp;{premiere}&nbsp;»</p>
          <footer>
            <cite className="not-italic">{auteur}</cite>
          </footer>
        </blockquote>
        {autres.slice(0, 2).map((c, i) => (
          <blockquote key={c} className={`pos p${i + 1} inc rv`}>
            <p>«&nbsp;{c}&nbsp;»</p>
            <footer>
              <cite className="not-italic">{auteur}</cite>
            </footer>
          </blockquote>
        ))}
      </div>
    </SectionFiche>
  );
}
