// Frise des étapes d'un dossier : le plus récent (le premier de la liste) est mis en avant.
// SERVEUR, aucun JavaScript. Une date de fait : jamais un compte à rebours.

export type Jalon = { date: string; libelle: string };

export function Jalons({
  titre,
  jalons,
}: {
  titre: string;
  jalons: readonly Jalon[];
}): React.JSX.Element {
  return (
    <ol
      aria-label={titre}
      className="m-0 ml-2 list-none border-l-2 border-[var(--color-border-strong)] p-0 text-[var(--color-fg)]"
    >
      {jalons.map((j, i) => (
        <li
          key={`${j.date}-${j.libelle}`}
          data-recent={i === 0 ? "true" : undefined}
          className="relative min-h-12 pb-4 pl-6 text-[18px] last:pb-0"
        >
          <span
            aria-hidden="true"
            className={`absolute top-1 -left-[0.55rem] rounded-full border-2 ${i === 0 ? "size-4 border-[var(--color-terracotta)] bg-[var(--color-terracotta)]" : "size-4 border-[var(--color-border-strong)] bg-[var(--color-paper)]"}`}
          />
          <span className="block text-[var(--color-fg-soft)]">{j.date}</span>
          <span className={i === 0 ? "text-lg font-[800]" : "font-medium"}>{j.libelle}</span>
        </li>
      ))}
    </ol>
  );
}
