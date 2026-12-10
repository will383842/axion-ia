import { PastilleInitiales } from "../blocs/PastilleInitiales";

/**
 * La photo dans le cadre (barre latérale, en-tête, « Moi ») : les initiales dessous, la vignette du dossier dessus.
 * Pas de photo (ou plus de photo) : la vignette répond 404 et les initiales restent seules, sans image cassée visible
 * (`alt` vide). La vignette est servie par `photo/vignette` (lien du dossier contrôlé). Serveur, zéro JavaScript.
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
        // eslint-disable-next-line @next/next/no-img-element -- vignette privée, no-store, hors optimiseur
        <img
          src={`${base}/photo/vignette`}
          alt=""
          width={256}
          height={256}
          loading="eager"
          decoding="async"
          className="absolute inset-0 size-full rounded-full object-cover text-transparent"
        />
      ) : null}
    </span>
  );
}
