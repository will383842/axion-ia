// La vraie première page de la fiche (mêmes miniatures que l'espace actuel). Dimensions fixes : CLS nul.

import type { SupportCatalogue } from "@/features/apporteurs-reseau/supports/catalogue";
import {
  cheminMiniature,
  HAUTEUR_MINIATURE,
  LARGEUR_MINIATURE,
} from "@/features/apporteurs-reseau/supports/miniatures";

export function VignetteFiche({
  fiche,
  prioritaire = false,
}: {
  fiche: SupportCatalogue;
  prioritaire?: boolean;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- miniature statique déjà en WebP
    <img
      src={cheminMiniature(fiche.cle)}
      alt={`Première page : ${fiche.titre}`}
      width={LARGEUR_MINIATURE}
      height={HAUTEUR_MINIATURE}
      loading={prioritaire ? "eager" : "lazy"}
      decoding="async"
      data-miniature={fiche.cle}
      className="border-border block h-auto w-full max-w-full rounded-lg border object-cover object-top"
      style={{ aspectRatio: `${LARGEUR_MINIATURE} / ${HAUTEUR_MINIATURE}` }}
    />
  );
}
