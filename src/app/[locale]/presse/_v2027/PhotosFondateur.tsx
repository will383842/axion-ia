/** Portraits du fondateur à télécharger (salle de presse et kit média v2027). Composant serveur. */
import Image from "next/image";
import Link from "next/link";

import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { LIENS_FICHES_PRESSE } from "@/content/photos-fondateur-pages";
import { MENTION_PHOTOS_PRESSE, PHOTOS_PRESSE_FONDATEUR } from "@/content/presse-photos-fondateur";

import { typo } from "./Morceaux";

export function PhotosFondateur2027() {
  return (
    <Section fond="sable" id="photos-fondateur" etiquette="t-pho">
      <Titre
        niveau={2}
        id="t-pho"
        texte={{ avant: "Autres ", accent: "portraits", apres: " du fondateur" }}
      />
      <ul className="pr-photos">
        {PHOTOS_PRESSE_FONDATEUR.map((ph) => (
          <li key={ph.src}>
            <figure>
              <Image
                src={ph.src}
                width={ph.largeur}
                height={ph.hauteur}
                sizes="(min-width: 900px) 280px, 80vw"
                alt={ph.alt}
                loading="lazy"
              />
              <figcaption>{ph.legende}</figcaption>
            </figure>
            <a className="p27-btn" href={ph.telechargement} download>
              Télécharger
            </a>
          </li>
        ))}
      </ul>
      <p className="pr-cond">{MENTION_PHOTOS_PRESSE}.</p>
    </Section>
  );
}

/** Les autres photos du fondateur : liens vers leurs fiches de la galerie. Kit média seulement (retiré de /fr/presse). */
export function FichesGalerie2027() {
  return (
    <Section id="photos-galerie" etiquette="fiches-photos-williams">
      <Titre
        niveau={2}
        id="fiches-photos-williams"
        texte={{ avant: "Ses photos dans la ", accent: "galerie" }}
      />
      <ul className="pr-photos pr-fiches">
        {LIENS_FICHES_PRESSE.map((l) => (
          <li key={l.href}>
            <Link href={l.href} prefetch={false}>
              {/* Vignette seulement si le fichier est dans le dépôt (la banque d'images n'existe pas en CI). */}
              {l.vignette.startsWith("/images/") ? (
                <span className="pr-vig">
                  {/* eslint-disable-next-line @next/next/no-img-element -- vignette statique, dimensions réelles fournies */}
                  <img
                    src={l.vignette}
                    width={l.largeur}
                    height={l.hauteur}
                    alt={l.alt}
                    loading="lazy"
                    decoding="async"
                  />
                </span>
              ) : null}
              <span>{typo(l.libelle)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Section>
  );
}
