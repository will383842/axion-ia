import Image from "next/image";
import { Link } from "@/i18n/navigation";
import { FOUNDER } from "@/lib/brand";
import { COORDONNEES_PUBLIQUES } from "@/lib/identite-legale-ssot";
import { WILLIAMS_PHOTO } from "@/lib/seo/williams-person";
import { WILLIAMS_PARCOURS } from "@/content/equipe/williams";
import { PHRASE_CONFIANCE_DIRIGEANT } from "./BlocQuiDirige";
import { Fleche } from "./SectionPersonne";

/**
 * « Qui dirige Axion-IA.com » dans la fiche (maquette v4 : carte pêche au pied de l'appel final, ronde
 * photo penchée, trois liens fléchés). Composant propre à la fiche : le bloc du hub (`BlocQuiDirige`)
 * ne change pas ; les textes en viennent (phrase de confiance) ou des sources du site (nom, rôle, liens).
 * Serveur seulement.
 */
export function QuiDirigeFiche({ surPageFondateur = false }: { surPageFondateur?: boolean }) {
  return (
    <div className="dc" role="group" aria-labelledby="qui-dirige-titre">
      <Image
        className="mono"
        src={WILLIAMS_PHOTO}
        width={240}
        height={240}
        sizes="120px"
        alt={`Portrait de ${FOUNDER.fullName}, fondateur et dirigeant d'Axion-IA.com`}
        loading="lazy"
      />
      <div>
        <h2 id="qui-dirige-titre">Qui dirige Axion-IA.com</h2>
        <p className="dc-nom">
          {FOUNDER.fullName}, {FOUNDER.jobTitleFr}
        </p>
        <ul role="list" className="dc-blocs">
          {WILLIAMS_PARCOURS.blocs.map((b) => (
            <li key={b.titre}>{b.titre}</li>
          ))}
        </ul>
        <p>{PHRASE_CONFIANCE_DIRIGEANT}</p>
        <div className="dl">
          {surPageFondateur ? null : (
            <Link href={{ pathname: "/equipe/[slug]", params: { slug: "williams" } }}>
              Voir la page de Williams Jullin
              <Fleche taille={22} />
            </Link>
          )}
          <a href={FOUNDER.linkedin} target="_blank" rel="noopener">
            Williams Jullin sur LinkedIn
            <Fleche taille={22} />
          </a>
          <a href={COORDONNEES_PUBLIQUES.linkedinEntreprise} target="_blank" rel="noopener">
            Axion-IA.com sur LinkedIn
            <Fleche taille={22} />
          </a>
        </div>
      </div>
    </div>
  );
}
