import type { ReactNode } from "react";
import { BandeauNuit } from "@/components/pages-2027/socle/BandeauNuit";
import Link from "next/link";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import type { FondSection } from "@/components/pages-2027/socle/Section";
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

/**
 * Appel final du glossaire et des ressources : bandeau commun (`BandeauNuit`), titre, phrase d'appui, un seul
 * « Réserver un appel » (adresse du registre) et le lien d'écriture.
 */
export function NuitFinale2027({
  depuis,
  appui,
  titre = {
    avant: "Du temps rendu à vos équipes, ",
    accent: "dans votre entreprise",
    apres: " ? Parlons-en.",
  },
}: {
  depuis: string;
  appui: string;
  titre?: TexteAccent;
}) {
  return (
    <BandeauNuit titre={titre} appui={appui}>
      <BoutonAppel depuis={depuis} />
      <Link href="/fr/contact" prefetch={false}>
        Une question ? Nous écrire
      </Link>
    </BandeauNuit>
  );
}
