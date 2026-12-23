/**
 * Section du hub `/fr/galerie` (lot L4) : un titre (H2 ou H3), quelques vignettes entières et
 * un lien « Voir les N images » vers la vue complète. Composant SERVEUR : aucun JS client.
 */
import Link from "next/link";
import { GalleryGrid } from "@/components/galerie/GalleryGrid";
import type { ComponentProps } from "react";

type Images = ComponentProps<typeof GalleryGrid>["images"];

interface Props {
  /** Ancre de la section (`#id`), reprise par le sommaire. */
  id: string;
  niveau: 2 | 3;
  titre: string;
  intro?: string | undefined;
  images: Images;
  /** Nombre d'images de la vue complète. */
  total: number;
  hrefToutVoir: string;
  /** Texte du lien, déjà au pluriel correct. */
  libelleToutVoir: string;
  locale: "fr" | "en";
  /** Vrai pour la toute première vignette de la page (seule image prioritaire). */
  premiereImagePrioritaire?: boolean;
}

export function SectionTheme({
  id,
  niveau,
  titre,
  intro,
  images,
  total,
  hrefToutVoir,
  libelleToutVoir,
  locale,
  premiereImagePrioritaire = false,
}: Props) {
  const Titre = niveau === 2 ? "h2" : "h3";
  return (
    <section id={id} aria-labelledby={`${id}-titre`} className={niveau === 2 ? "mt-14" : "mt-8"}>
      <Titre
        id={`${id}-titre`}
        className={`mb-3 scroll-mt-24 font-bold text-gray-900 ${niveau === 2 ? "text-2xl" : "text-xl"}`}
      >
        {titre}
      </Titre>
      {intro && <p className="mb-4 max-w-3xl text-base leading-relaxed text-gray-700">{intro}</p>}
      {images.length > 0 && (
        <GalleryGrid
          images={images}
          locale={locale}
          variant="section"
          firstImagePriority={premiereImagePrioritaire}
        />
      )}
      {total > 0 && (
        <p className="mt-4">
          <Link
            href={hrefToutVoir}
            className="text-terracotta text-base font-semibold hover:underline"
          >
            {libelleToutVoir}
          </Link>
        </p>
      )}
    </section>
  );
}
