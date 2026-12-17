import type { ReactNode } from "react";
import Link from "next/link";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import type { TexteAccent } from "@/components/pages-2027/socle/texte";

/** Clé de la feuille de la famille : `public/refonte/pages/comparatifs-observatoire.css`. */
export const FEUILLE_FAMILLE = "comparatifs-observatoire";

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
 * Héros commun : fil d'Ariane visible (+ BreadcrumbList), pastille, H1 unique (`#hero-heading`), appui, boutons,
 * date, « En bref » citable. `visuel` = illustration SVG serveur à droite (au-dessus du texte au téléphone : non, après).
 */
export function Heros2027({
  fil,
  pastille,
  titre,
  appui,
  interet,
  actions,
  maj,
  visuel,
  extra,
}: {
  fil: ReadonlyArray<{ nom: string; href: string }>;
  pastille: ReadonlyArray<string>;
  titre: TexteAccent;
  appui?: string;
  interet?: string;
  actions: ReactNode;
  maj: ReactNode;
  visuel: ReactNode;
  extra?: ReactNode;
}) {
  return (
    <section aria-labelledby="hero-heading" className="p27-sec p27-sec--peche cx-hero">
      <div className="p27-in">
        <FilAriane items={fil} />
        <div className="cx-hero-g">
          <div className="cx-tx">
            <p className="cx-chip">
              {pastille.map((m) => (
                <span key={m} className="cx-nw">
                  {m}
                </span>
              ))}
            </p>
            <Titre niveau={1} texte={titre} id="hero-heading" large />
            {appui ? <p className="cx-appui">{appui}</p> : null}
            {interet ? <p className="cx-interet">{interet}</p> : null}
            <div className="cx-act">{actions}</div>
            <p className="cx-maj">{maj}</p>
          </div>
          <div className="cx-vis-w">{visuel}</div>
        </div>
        {extra}
      </div>
    </section>
  );
}

/** « En bref » citable (norme N10) : bande propre, toujours visible. */
export function Bref2027({ texte, attrs }: { texte: string; attrs?: Record<string, string> }) {
  return (
    <section aria-label="En bref" className="p27-sec cx-bande-bref">
      <div className="p27-in">
        <div className="cx-bref" {...attrs}>
          <b>En bref</b>
          <p data-en-bref>{texte}</p>
        </div>
      </div>
    </section>
  );
}

/** Dernier écran : un seul bouton « Réserver un appel » (adresse du registre), jamais de durée. */
export function AppelFinal2027({ titre, depuis }: { titre: TexteAccent; depuis: string }) {
  return (
    <Section fond="mocha" id="appel-final" etiquette="t-final">
      <Titre niveau={2} texte={titre} id="t-final" large />
      <div className="cx-act">
        <BoutonAppel depuis={depuis} micro />
        <Link className="cx-lien cx-lien--clair" href="/fr/contact" prefetch={false}>
          Une question ? Nous écrire
        </Link>
      </div>
    </Section>
  );
}
