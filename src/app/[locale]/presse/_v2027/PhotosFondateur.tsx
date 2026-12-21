/** Portraits du fondateur à télécharger (salle de presse et kit média v2027). Composant serveur. */
import { ArrowRight } from "lucide-react";
import Image from "next/image";

import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { MENTION_PHOTOS_PRESSE, PHOTOS_PRESSE_FONDATEUR } from "@/content/presse-photos-fondateur";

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
              Télécharger <ArrowRight className="pr-chev" aria-hidden="true" focusable="false" />
            </a>
          </li>
        ))}
      </ul>
      <p className="pr-cond">{MENTION_PHOTOS_PRESSE}.</p>
    </Section>
  );
}
