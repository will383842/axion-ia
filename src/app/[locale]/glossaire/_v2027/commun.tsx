import type { ReactNode } from "react";
import Link from "next/link";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { Section, type FondSection } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import type { TexteAccent } from "@/components/pages-2027/socle/texte";

/** Clé de la feuille propre au glossaire (pictogrammes, recherche, visuel) : `public/refonte/pages/glossaire.css`. */
export const FEUILLE_GLOSSAIRE = "glossaire";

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

/** Les deux feuilles du glossaire (hub et fiche) : la feuille de la famille, puis celle du glossaire. */
export function FeuillesGlossaire2027() {
  return (
    <>
      <FeuillePage2027 cle={FEUILLE_FAMILLE} />
      <FeuillePage2027 cle={FEUILLE_GLOSSAIRE} />
    </>
  );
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
  etiquetteBref = "En bref",
  classeBref = "gr-bref",
  haut,
  apresTitre,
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
  /** Étiquette au-dessus du texte court (« En bref » par défaut ; la fiche pose la question du mot). */
  etiquetteBref?: string;
  /** Classe du bloc de texte court (`gr-def` : définition citable de la fiche). */
  classeBref?: string;
  haut?: ReactNode;
  /** Entre le titre et le texte court (champ de recherche du hub). */
  apresTitre?: ReactNode;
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
          {apresTitre}
          <div className={classeBref} {...brefAttrs}>
            <b>{etiquetteBref}</b>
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
          Une question ? Nous écrire
        </Link>
      </div>
    </Section>
  );
}

/**
 * Bandeau d'appel final des maquettes 29 : titre, phrase d'appui, UN seul « Réserver un appel » (adresse du registre),
 * lien d'écriture, puis la scène de nuit de la maquette (`public/refonte/pages/glossaire/`, décorative).
 */
export function NuitFinale2027({
  depuis,
  appui,
  titre = { avant: "Du temps rendu à vos équipes, ", accent: "chez vous", apres: " ? Parlons-en." },
}: {
  depuis: string;
  appui: string;
  titre?: TexteAccent;
}) {
  return (
    <section id="appel-final" aria-labelledby="t-final" className="gr-nuit">
      <div className="p27-in">
        <Titre niveau={2} texte={titre} id="t-final" />
        <p className="gr-nuit-st">{appui}</p>
        <div className="gr-nuit-act">
          <BoutonAppel
            depuis={depuis}
            classe="p27-btn btn-p gr-btn"
            fleche={
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                focusable="false"
              >
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            }
          />
          <Link className="gr-lf" href="/fr/contact" prefetch={false}>
            Une question ? Nous écrire
          </Link>
        </div>
      </div>
      <picture>
        <source
          media="(max-width:767px)"
          srcSet="/refonte/pages/glossaire/nuit-m.svg"
          width="390"
          height="180"
        />
        <img
          src="/refonte/pages/glossaire/nuit-d.svg"
          alt=""
          width="1440"
          height="300"
          loading="lazy"
          decoding="async"
        />
      </picture>
    </section>
  );
}
