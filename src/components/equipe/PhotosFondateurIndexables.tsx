/**
 * Photos du fondateur sur une page indexable stable : portraits fixes et liens vers les fiches de la
 * galerie, avec vignette. Composant serveur, images paresseuses, aucun JavaScript client.
 */
import Image from "next/image";
import Link from "next/link";

import { LIENS_FICHES_FONDATEUR, PORTRAITS_STABLES } from "@/content/photos-fondateur-pages";

export function PortraitsFondateurStables() {
  return (
    <section aria-labelledby="portraits-williams" className="mx-auto w-full max-w-6xl px-4 py-10">
      <h2 id="portraits-williams" className="font-serif text-2xl font-medium">
        Portraits de Williams Jullin
      </h2>
      <ul className="mt-6 grid list-none grid-cols-2 gap-4 p-0 sm:grid-cols-4">
        {PORTRAITS_STABLES.map((p) => (
          <li key={p.src}>
            <Image
              src={p.src}
              width={p.largeur}
              height={p.hauteur}
              sizes="(min-width: 640px) 200px, 45vw"
              alt={p.alt}
              loading="lazy"
              className="h-auto w-full rounded-lg"
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

export function LiensFichesFondateur({ titre = "Photos de Williams Jullin dans la galerie" }) {
  return (
    <section
      aria-labelledby="fiches-photos-williams"
      className="mx-auto w-full max-w-6xl px-4 py-10"
    >
      <h2 id="fiches-photos-williams" className="font-serif text-2xl font-medium">
        {titre}
      </h2>
      <ul className="mt-6 grid list-none grid-cols-2 gap-4 p-0 sm:grid-cols-4">
        {LIENS_FICHES_FONDATEUR.map((l) => (
          <li key={l.href}>
            <Link href={l.href} prefetch={false} className="flex flex-col gap-2">
              {/* Vignette seulement si le fichier est dans le dépôt : la banque d'images (`/image-bank/…`)
                  n'existe pas en CI, où une vignette absente donnerait un 404 sur la page. */}
              {l.vignette.startsWith("/images/") ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={l.vignette}
                  width={l.largeur}
                  height={l.hauteur}
                  alt={l.alt}
                  loading="lazy"
                  decoding="async"
                  className="h-auto w-full rounded-lg"
                />
              ) : null}
              <span className="text-base underline">{l.libelle}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Les deux blocs à la suite : un seul enfant dans l'arbre de la fiche. */
export function PhotosFondateurDeLaFiche() {
  return (
    <>
      <PortraitsFondateurStables />
      <LiensFichesFondateur />
    </>
  );
}
