/**
 * Photos du fondateur sur une page indexable stable : liens vers les fiches de la galerie, avec
 * vignette. Chaque photo n'apparaît qu'une fois par page. Composant serveur, images paresseuses,
 * aucun JavaScript client.
 */
import Link from "next/link";

import { LIENS_FICHES_FONDATEUR, LIENS_FICHES_PRESSE } from "@/content/photos-fondateur-pages";

/**
 * `tout` : les 13 fiches (fiche du fondateur). Par défaut, les pages presse : sans les quatre portraits
 * qu'elles proposent déjà en téléchargement juste au-dessus.
 */
export function LiensFichesFondateur({
  titre = "Photos de Williams Jullin dans la galerie",
  tout = false,
}: {
  titre?: string;
  tout?: boolean;
}) {
  const liens = tout ? LIENS_FICHES_FONDATEUR : LIENS_FICHES_PRESSE;
  return (
    <section
      aria-labelledby="fiches-photos-williams"
      className="mx-auto w-full max-w-6xl px-4 py-10"
    >
      <h2 id="fiches-photos-williams" className="font-serif text-2xl font-medium">
        {titre}
      </h2>
      <ul className="mt-6 grid list-none grid-cols-2 gap-4 p-0 sm:grid-cols-4">
        {liens.map((l) => (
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

/** Fiche du fondateur : toutes ses photos, une seule fois chacune. */
export function PhotosFondateurDeLaFiche() {
  return <LiensFichesFondateur tout />;
}
