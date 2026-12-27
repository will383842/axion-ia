/** « À lire aussi » : un lien vers une page fermée ou un cas non publié n'est pas rendu. */
import { cheminPage } from "../liens";
import type { Lien } from "../types";

export interface Cible {
  slug: string;
  nom: string;
}

export function Liens({
  liens,
  ouvertes,
  cas,
}: {
  liens: ReadonlyArray<Lien>;
  ouvertes: ReadonlyArray<Cible>;
  cas: ReadonlyArray<{ id: string; titre: string; href: string }>;
}) {
  const rendus = liens.flatMap((l) => {
    if (l.type === "site") return [{ href: l.href, nom: l.libelle }];
    if (l.type === "cas") {
      return cas.filter((x) => x.id === l.id).map((x) => ({ href: x.href, nom: x.titre }));
    }
    return ouvertes
      .filter((o) => o.slug === l.slug)
      .map((o) => ({ href: cheminPage(o.slug), nom: o.nom }));
  });
  if (rendus.length === 0) return null;
  return (
    <nav className="aa-sec aa-lire" aria-label="À lire aussi">
      <div className="p27-in">
        <ul>
          {rendus.map((l) => (
            <li key={l.href}>
              <a href={l.href}>{l.nom}</a>
            </li>
          ))}
        </ul>
      </div>
    </nav>
  );
}
