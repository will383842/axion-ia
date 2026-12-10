import { PastilleInitiales } from "../blocs/PastilleInitiales";

/**
 * La photo dans le cadre (barre latérale, en-tête, « Moi ») : les initiales dessous, la vignette du dossier dessus.
 * Pas de photo (ou plus de photo) : la vignette répond 404 et les initiales restent seules, sans pictogramme d'image
 * cassée (image de fond). La vignette est servie par `photo/vignette` (lien du dossier contrôlé). Serveur, zéro JavaScript.
 */
export function PhotoCadre({
  nom,
  base,
  className = "size-10 text-[16px]",
}: {
  nom: string;
  /** `/apporteur/dossier/<id>/<jeton>` ; absent en console : initiales seules. */
  base: string | null;
  className?: string;
}) {
  return (
    <span className={`relative inline-flex shrink-0 ${className}`}>
      <PastilleInitiales nom={nom} className="size-full" />
      {base ? (
        // Image de fond, pas <img> : une vignette absente (404) n'affiche RIEN, jamais le pictogramme d'image cassée.
        <span
          aria-hidden="true"
          data-photo-cadre
          style={{ backgroundImage: `url("${base}/photo/vignette")` }}
          className="absolute inset-0 rounded-full bg-cover bg-center"
        />
      ) : null}
    </span>
  );
}
