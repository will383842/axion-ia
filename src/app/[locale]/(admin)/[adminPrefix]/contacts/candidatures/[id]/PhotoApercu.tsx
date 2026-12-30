"use client";
// use-client: onError de l'image (antivirus, fichier illisible) — sinon image cassée sans un mot.

import { useState } from "react";

export function PhotoApercu({ href, alt }: { href: string; alt: string }): React.ReactElement {
  const [echec, setEchec] = useState(false);

  if (echec) {
    return <p className="admin-meta-small">Photo non affichée : ouvrez-la pour voir pourquoi.</p>;
  }

  return (
    // Pas de <Link> : préchargé, il lancerait la route (contrôle, journal d'accès) sans clic.
    <a href={href} className="inline-block">
      {/* `next/image` est écarté : la route est authentifiée et hors web-root, l'optimiseur ne
          peut pas la lire. Dimensions fixées pour ne provoquer aucun décalage au chargement. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={href}
        alt={alt}
        width={96}
        height={96}
        className="h-24 w-24 rounded-[var(--radius-admin-sm)] object-cover"
        onError={() => setEchec(true)}
        // L'échec peut précéder l'hydratation : on le relit au montage.
        ref={(img) => {
          if (img?.complete && img.naturalWidth === 0) setEchec(true);
        }}
      />
    </a>
  );
}
