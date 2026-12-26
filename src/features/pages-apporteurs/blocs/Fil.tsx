/** Fil d'Ariane visible : les mêmes niveaux que dans les données structurées. */
import type { Niveau } from "../seo";

export function Fil({ niveaux }: { niveaux: ReadonlyArray<Niveau> }) {
  return (
    <nav className="aa-fil" aria-label="Fil d'Ariane">
      <ol>
        {niveaux.map((n) => (
          <li key={n.nom} aria-current={n.href ? undefined : "page"}>
            {n.href ? <a href={n.href}>{n.nom}</a> : n.nom}
          </li>
        ))}
      </ol>
    </nav>
  );
}
