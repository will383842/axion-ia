/**
 * « Parcourir par thème » (lot L4) : liens d'ancre vers les sections du hub, sans JavaScript.
 * Composant SERVEUR.
 */
import Link from "next/link";

export interface EntreeSommaire {
  id: string;
  titre: string;
}

export function SommaireThemes({
  entrees,
  libelle,
}: {
  entrees: ReadonlyArray<EntreeSommaire>;
  libelle: string;
}) {
  return (
    <nav aria-label={libelle} className="mb-10">
      <p className="mb-3 text-base font-semibold text-gray-900">{libelle}</p>
      <ul className="flex flex-wrap gap-2">
        {entrees.map((e) => (
          <li key={e.id}>
            <Link
              href={`#${e.id}`}
              className="hover:border-terracotta hover:text-terracotta inline-flex items-center rounded-full border border-gray-200 bg-white px-4 py-2 text-base font-medium whitespace-nowrap text-gray-700 transition-colors"
            >
              {e.titre}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
