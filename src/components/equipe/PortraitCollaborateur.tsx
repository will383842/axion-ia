import Image from "next/image";
import { preload } from "react-dom";
import type { FichePublique } from "@/lib/equipe";
import { AvatarInitiales } from "./AvatarInitiales";

/**
 * Vraie photo seulement si elle porte un consentement daté ; sinon avatar à initiales.
 * Le conteneur réserve la place (4:5, ou carré avec `carre`) : CLS 0.
 *
 * Photo à adresse lisible (`photo.variantes`) : `<picture>` AVIF puis WebP, dimensions réelles, jamais
 * l'optimiseur `/_next/image`. Sans `variantes` : rendu historique, carré.
 */
export function PortraitCollaborateur({
  fiche,
  sizes = "(min-width: 1024px) 420px, 240px",
  priority = false,
  className,
  decoratif = false,
  carre = false,
  arche = false,
}: {
  fiche: Pick<FichePublique, "nom" | "initiales" | "categorie" | "photo">;
  sizes?: string;
  priority?: boolean;
  className?: string;
  /** Nom écrit à côté : photo `alt=""`, avatar masqué aux lecteurs d'écran. */
  decoratif?: boolean;
  /** Cartes et mini-fiches : variante carrée 256 px (avec `variantes` seulement). */
  carre?: boolean;
  /** Arche des maquettes (haut en demi-cercle, bas arrondi) ; l'arche porte le ratio (cadre `h-full w-full`, sans `aspect-ratio`). */
  arche?: boolean;
}) {
  const photo =
    fiche.photo?.src && !Number.isNaN(Date.parse(fiche.photo.consentementLe ?? ""))
      ? fiche.photo
      : null;
  const variantes = photo?.variantes;
  if (photo && variantes && priority && !carre) {
    // Élément LCP : l'image est demandée avant le HTML qui la suit.
    preload(photo.src, {
      as: "image",
      fetchPriority: "high",
      imageSrcSet: variantes.avif,
      imageSizes: sizes,
      type: "image/avif",
    });
  }
  // Dans l'arche, c'est l'arche qui porte le ratio : un `aspect-ratio` ici ferait ignorer `inset:0` (cadre plus haut que l'arche, photo coupée).
  const forme = arche
    ? "h-full w-full"
    : photo && variantes && !carre
      ? "aspect-[4/5]"
      : "aspect-square";
  return (
    <div
      className={`relative ${forme} overflow-hidden ${arche ? "rounded-[999px_999px_2rem_2rem]" : "rounded-3xl"}${className ? ` ${className}` : ""}`}
    >
      {photo && variantes ? (
        <picture>
          <source
            type="image/avif"
            srcSet={carre ? variantes.carre256Avif : variantes.avif}
            sizes={carre ? undefined : sizes}
          />
          <source
            type="image/webp"
            srcSet={carre ? variantes.carre256 : variantes.webp}
            sizes={carre ? undefined : sizes}
          />
          <img
            src={carre ? variantes.carre256 : photo.src}
            width={carre ? 256 : photo.largeur}
            height={carre ? 256 : photo.hauteur}
            alt={decoratif ? "" : photo.alt}
            decoding="async"
            fetchPriority={priority ? "high" : "auto"}
            loading={priority ? "eager" : "lazy"}
            className="absolute inset-0 h-full w-full object-cover"
          />
        </picture>
      ) : photo ? (
        <Image
          src={photo.src}
          alt={decoratif ? "" : photo.alt}
          width={photo.largeur}
          height={photo.hauteur}
          sizes={sizes}
          priority={priority}
          // Photos servies par nos routes (`/api/equipe/photo/…`, `/equipe/photo/…`) : jamais via
          // l'optimiseur, dont le cache d'un an survivrait à un retrait de photo (cf. photo-publique.ts).
          // Aperçu dans l'espace : adresse à jeton, jamais dans le cache de l'optimiseur.
          unoptimized={
            photo.src.startsWith("/api/equipe/photo/") ||
            photo.src.startsWith("/equipe/photo/") ||
            photo.src.startsWith("/apporteur/dossier/")
          }
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        <AvatarInitiales
          initiales={fiche.initiales}
          nom={fiche.nom}
          categorie={fiche.categorie}
          decoratif={decoratif}
        />
      )}
    </div>
  );
}
