/** Une case par unité, les `valeur` premières remplies (jauge « x sur y »). */
export function Segments({
  valeur,
  total,
  dit,
  couleur = "var(--cd-vert)",
}: {
  valeur: number;
  total: number;
  dit: string;
  couleur?: string;
}): React.ReactElement {
  return (
    <div role="img" aria-label={dit} className="flex gap-1">
      {Array.from({ length: Math.max(0, total) }, (_, i) => (
        <span
          key={i}
          data-rempli={i < valeur ? "oui" : "non"}
          className="h-3 flex-1 rounded-full"
          style={{ background: i < valeur ? couleur : "var(--cd-trait)" }}
        />
      ))}
    </div>
  );
}
