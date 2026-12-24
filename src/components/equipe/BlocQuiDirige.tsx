import Image from "next/image";
import { ExternalLink, UserRound } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { FOUNDER } from "@/lib/brand";
import { COORDONNEES_PUBLIQUES } from "@/lib/identite-legale-ssot";
import { photoFondateurPour } from "@/lib/equipe/photo-fondateur";
import { WILLIAMS_PARCOURS } from "@/content/equipe/williams";

/** Phrase de confiance commune (texte fixe, montré à Will avant allumage). */
export const PHRASE_CONFIANCE_DIRIGEANT =
  "Axion-IA.com est une entreprise française (SAS). Son dirigeant est identifié et joignable : vous savez à qui vous parlez.";

const BOUTON =
  "border-border-strong bg-paper text-fg hover:text-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full border px-5 text-[15px] font-medium focus-visible:outline-2 focus-visible:outline-offset-2 md:w-auto";

/**
 * Carte « Qui dirige Axion-IA.com » : le vrai portrait, le nom, le rôle, trois lignes tirées de la
 * page de Williams Jullin (importées, jamais recopiées), une phrase de confiance et trois boutons.
 * Composant serveur, sans prop : réutilisé tel quel par le hub. Aucun JSON-LD (le lien
 * `Organization.founder` est posé par le layout).
 */
export function BlocQuiDirige({
  surPageFondateur = false,
  cle,
}: { surPageFondateur?: boolean; cle?: string } = {}) {
  const photo = photoFondateurPour(cle);
  return (
    <article
      aria-labelledby="qui-dirige-titre"
      className="bg-sand rounded-2xl p-6 md:flex md:items-start md:gap-8 md:p-8"
    >
      <div className="aspect-square h-28 w-28 shrink-0 overflow-hidden rounded-full md:h-40 md:w-40">
        <Image
          src={photo.src800}
          width={800}
          height={800}
          sizes="(min-width: 768px) 160px, 112px"
          alt={photo.alt}
          loading="lazy"
          className="h-full w-full object-cover"
        />
      </div>
      <div className="mt-5 min-w-0 md:mt-0">
        <p id="qui-dirige-titre" className="text-fg text-lg font-bold">
          {FOUNDER.fullName}
        </p>
        <p className="text-fg-soft mt-1">{FOUNDER.jobTitleFr}</p>
        <ul role="list" className="text-fg mt-4 grid gap-1.5">
          {WILLIAMS_PARCOURS.blocs.map((b) => (
            <li key={b.titre}>{b.titre}</li>
          ))}
        </ul>
        <p className="text-fg-soft mt-4 max-w-prose leading-relaxed">
          {PHRASE_CONFIANCE_DIRIGEANT}
        </p>
        <div className="mt-6 flex flex-col gap-3 md:flex-row md:flex-wrap">
          {surPageFondateur ? null : (
            <Link
              href={{ pathname: "/equipe/[slug]", params: { slug: "williams" } }}
              className={BOUTON}
            >
              <UserRound aria-hidden="true" focusable="false" className="h-5 w-5" />
              Voir la page de Williams Jullin
            </Link>
          )}
          <a href={FOUNDER.linkedin} target="_blank" rel="noopener" className={BOUTON}>
            <ExternalLink aria-hidden="true" focusable="false" className="h-5 w-5" />
            Williams Jullin sur LinkedIn
          </a>
          <a
            href={COORDONNEES_PUBLIQUES.linkedinEntreprise}
            target="_blank"
            rel="noopener"
            className={BOUTON}
          >
            <ExternalLink aria-hidden="true" focusable="false" className="h-5 w-5" />
            Axion-IA.com sur LinkedIn
          </a>
        </div>
      </div>
    </article>
  );
}
