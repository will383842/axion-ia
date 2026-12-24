import Image from "next/image";
import { Link } from "@/i18n/navigation";
import { FOUNDER } from "@/lib/brand";
import { COORDONNEES_PUBLIQUES } from "@/lib/identite-legale-ssot";
import { photoFondateurPour } from "@/lib/equipe/photo-fondateur";
import { avecMarque } from "./marque";
import { Fleche } from "./SectionPersonne";

/**
 * « Qui dirige Axion-IA.com » dans la fiche (maquette v4 : carte pêche au pied de l'appel final, ronde
 * photo penchée, trois liens fléchés). Composant propre à la fiche : le bloc du hub (`BlocQuiDirige`)
 * ne change pas ; les textes en viennent (phrase de confiance) ou des sources du site (nom, rôle, liens).
 * Serveur seulement.
 */
export function QuiDirigeFiche({
  surPageFondateur = false,
  cle,
}: {
  surPageFondateur?: boolean;
  /** Slug de la page collaborateur : fixe la photo de Williams (toujours la même pour ce slug). Sans clé : portrait n° 15. */
  cle?: string;
}) {
  const photo = photoFondateurPour(cle);
  return (
    <div className="dc" role="group" aria-labelledby="qui-dirige-titre">
      <Image
        className="mono"
        src={photo.src400}
        width={240}
        height={240}
        sizes="120px"
        alt={photo.alt}
        loading="lazy"
      />
      <div>
        <h2 id="qui-dirige-titre">
          <span>{avecMarque("Qui dirige Axion-IA.com")}</span>
        </h2>
        <p>
          <span>
            {avecMarque(
              `Axion-IA.com a été fondée par ${FOUNDER.fullName}, qui la dirige. Entreprise française, elle aide les entreprises à gagner en rentabilité avec l'IA : la Journée IA, puis l'intégration de l'IA dans leurs outils.`,
            )}
          </span>
        </p>
        <div className="dl">
          {surPageFondateur ? null : (
            <Link href={{ pathname: "/equipe/[slug]", params: { slug: "williams" } }}>
              La page de Williams Jullin
              <Fleche taille={22} />
            </Link>
          )}
          <a href={FOUNDER.linkedin} target="_blank" rel="noopener">
            Williams Jullin sur LinkedIn
            <Fleche taille={22} />
          </a>
          <a href={COORDONNEES_PUBLIQUES.linkedinEntreprise} target="_blank" rel="noopener">
            <span>{avecMarque("Axion-IA.com sur LinkedIn")}</span>
            <Fleche taille={22} />
          </a>
        </div>
      </div>
    </div>
  );
}
