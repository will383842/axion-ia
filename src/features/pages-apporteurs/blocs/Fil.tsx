/** Fil d'Ariane visible : les mêmes niveaux que dans les données structurées. */
import type { Niveau } from "../seo";

export function Fil({ niveaux }: { niveaux: ReadonlyArray<Niveau> }) {
  return (
    <nav className="aa-fil" aria-label="Fil d'Ariane">
      <ol>
        {niveaux.map((n, i) => {
          // La page courante reste un texte à l'écran ; son adresse ne sert qu'aux données structurées.
          const courant = i === niveaux.length - 1;
          return (
            <li key={n.nom} aria-current={courant ? "page" : undefined}>
              {courant ? n.nom : <a href={n.href}>{n.nom}</a>}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
