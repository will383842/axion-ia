import { PastilleInitiales } from "../blocs/PastilleInitiales";

/**
 * La photo dans le cadre (barre latérale, en-tête, « Moi ») : les initiales dessous, la vignette du dossier dessus.
 * Pas de photo (ou plus de photo) : la vignette répond vide (204) et les initiales restent seules, sans pictogramme d'image
 * cassée (image de fond). La vignette est servie par `photo/vignette` (lien du dossier contrôlé). Serveur, zéro JavaScript.
 */
export function PhotoCadre({
  nom,
  dossier,
  className = "size-10 text-[18px]",
}: {
  nom: string;
  /** Identifiant et jeton du dossier (encodés ici, avant d'entrer dans `url("...")`) ; absent en console : initiales seules. */
  dossier: { id: string; jeton: string } | null;
  className?: string;
}) {
  return (
    <span className={`relative inline-flex shrink-0 ${className}`}>
      <PastilleInitiales nom={nom} brique className="size-full" />
      {dossier ? (
        // Image de fond, pas <img> : une vignette absente n'affiche RIEN, jamais le pictogramme d'image cassée.
        <span
          aria-hidden="true"
          data-photo-cadre
          style={{
            backgroundImage: `url("/apporteur/dossier/${encodeURIComponent(dossier.id)}/${encodeURIComponent(dossier.jeton)}/photo/vignette")`,
          }}
          className="absolute inset-0 rounded-full bg-cover bg-center"
        />
      ) : null}
    </span>
  );
}
