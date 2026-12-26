"use client";
// use-client: seul le navigateur sait qu'un fichier manque (404) ; il faut alors écrire « Aperçu indisponible ».
//
// Correctif P0 audit UX 2026-08 — aucune miniature nulle part dans la console
// image-bank (vue d'ensemble, bibliothèque, fiche détail affichaient toutes un
// carré gris `.admin-image-placeholder`, sur ~200+ images choisies à l'aveugle
// par titre/slug).
//
// `<img>` natif volontairement (pas next/image) : la console admin n'utilise
// nulle part next/image (pas de `remotePatterns` configurés pour le CDN admin,
// cf. `next.config.ts` — seul `images.unsplash.com` y figure pour les
// témoignages publics). Un `<img>` lazy suffit pour des vignettes de liste.
//
// L'image s'affiche entière, posée sur un damier neutre qui ne paraît que derrière ses parties
// transparentes : un logo blanc se voit comme un logo foncé. Pas de LQIP en fond : il dépasserait en
// liseré flou autour de l'image, et en noir derrière un logo transparent (c'est un JPEG). Le cadre
// réserve la hauteur : aucun décalage de mise en page (CLS) à l'arrivée.

import { useCallback, useState } from "react";

interface AdminImageThumbProps {
  /** URL résolue (cf. `resolveAdminThumbSrc`) ou `null` → « Aperçu indisponible ». */
  src: string | null;
  alt: string;
  /** Dimensions en base : l'image prend sa vraie forme, le damier ne déborde pas autour. */
  width: number;
  height: number;
  /** Fiche détail (aspect 3/2, plus grande) vs cartes de liste (4/3). */
  large?: boolean;
  /** `true` = chargement eager (image au-dessus de la ligne de flottaison, fiche détail). */
  priority?: boolean;
}

export function AdminImageThumb({
  src,
  alt,
  width,
  height,
  large,
  priority,
}: AdminImageThumbProps): React.ReactElement {
  const [srcEnEchec, setSrcEnEchec] = useState<string | null>(null);
  // L'échec peut précéder l'hydratation : `onError` ne le verrait pas.
  const verifier = useCallback(
    (img: HTMLImageElement | null) => {
      if (img?.getAttribute("src") && img.complete && img.naturalWidth === 0) setSrcEnEchec(src);
    },
    [src],
  );

  // join(" ") plutôt qu'un template literal : le tri de classes du formatter
  // supprime un espace de tête à l'intérieur d'une chaîne conditionnelle, ce
  // qui collait les deux classes en une seule classe inexistante.
  if (!src || srcEnEchec === src) {
    return (
      <div
        className={["admin-image-placeholder", large ? "admin-image-placeholder-large" : ""]
          .filter(Boolean)
          .join(" ")}
      >
        Aperçu indisponible
      </div>
    );
  }

  const proportions =
    width > 0 && height > 0
      ? ({ "--ratio-image": `${width} / ${height}` } as React.CSSProperties)
      : undefined;

  return (
    <div
      className={["admin-image-thumb", large ? "admin-image-thumb-large" : ""]
        .filter(Boolean)
        .join(" ")}
    >
      <img
        ref={verifier}
        src={src}
        alt={alt}
        style={proportions}
        loading={priority ? "eager" : "lazy"}
        decoding="async"
        onError={() => setSrcEnEchec(src)}
      />
    </div>
  );
}
