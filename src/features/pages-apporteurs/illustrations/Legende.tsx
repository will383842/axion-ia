/** Les mots de la page posés sous un dessin, en HTML : ils suivent l'échelle commune et ne débordent pas. */
export function Legende({ mots }: { mots: ReadonlyArray<string> }) {
  if (mots.length === 0) return null;
  return (
    <ul className="aa-legende">
      {mots.map((m) => (
        <li key={m}>{m}</li>
      ))}
    </ul>
  );
}
