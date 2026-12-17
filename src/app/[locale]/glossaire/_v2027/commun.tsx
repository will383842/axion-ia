import type { ReactNode } from "react";
import Link from "next/link";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { Section, type FondSection } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import type { TexteAccent } from "@/components/pages-2027/socle/texte";

/** Clé de la feuille de la famille : `public/refonte/pages/glossaire-ressources.css`. */
export const FEUILLE_FAMILLE = "glossaire-ressources";

export function dateLisible(iso: string): string {
  return new Date(iso).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function Feuille2027() {
  return <FeuillePage2027 cle={FEUILLE_FAMILLE} />;
}

/**
 * Héros commun : fil d'Ariane visible (+ BreadcrumbList), lien de retour de 44 px au téléphone, H1 unique,
 * « En bref » toujours visible (citation pour les IA, norme N10), date.
 */
export function Heros2027({
  fond,
  fil,
  retour,
  titre,
  bref,
  brefAttrs,
  haut,
  bas,
  droite,
  maj,
}: {
  fond: FondSection;
  fil: ReadonlyArray<{ nom: string; href: string }>;
  retour: { nom: string; href: string };
  titre: TexteAccent;
  bref: ReactNode;
  brefAttrs?: Record<string, string>;
  haut?: ReactNode;
  bas?: ReactNode;
  droite?: ReactNode;
  maj: ReactNode;
}) {
  return (
    <section aria-labelledby="hero-heading" className={`p27-sec p27-sec--${fond} gr-hero`}>
      <div className="p27-in">
        <div>
          <FilAriane items={fil} />
          <Link className="gr-retour" href={`/fr${retour.href}`} prefetch={false}>
            ‹ {retour.nom}
          </Link>
          {haut}
          <Titre niveau={1} texte={titre} id="hero-heading" large />
          <div className="gr-bref" {...brefAttrs}>
            <b>En bref</b>
            {bref}
          </div>
          {bas}
          <p className="gr-maj">{maj}</p>
        </div>
        {droite ? <div>{droite}</div> : null}
      </div>
    </section>
  );
}

/** Dernier écran : un seul bouton « Réserver un appel » (adresse du registre), jamais de durée. */
export function AppelFinal2027({ titre, depuis }: { titre: TexteAccent; depuis: string }) {
  return (
    <Section fond="mocha" id="appel-final" etiquette="t-final">
      <Titre niveau={2} texte={titre} id="t-final" large />
      <div className="gr-act">
        <BoutonAppel depuis={depuis} micro />
        <Link className="gr-lien" href="/fr/contact" prefetch={false}>
          Vous préférez écrire ? Nous écrire
        </Link>
      </div>
    </Section>
  );
}
