import { Fragment, type ReactNode } from "react";
import Link from "next/link";
import { BandeauNuit } from "@/components/pages-2027/socle/BandeauNuit";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { Titre } from "@/components/pages-2027/socle/Titre";
import type { TexteAccent } from "@/components/pages-2027/socle/texte";
import { Picto } from "./visuels/Visuels";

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
    <section aria-labelledby="hero-heading" className="p27-sec cx-hero">
      <div className="p27-in">
        <FilAriane items={fil} classe="cx-fil" />
        <div className="cx-hero-g">
          <div className="cx-tx">
            <p className="cx-chip">
              {/* Le séparateur « · » reste collé à la fin de la ligne qui précède, jamais en début de ligne. */}
              {pastille.map((m, i) => (
                <Fragment key={m}>
                  {i > 0 ? " " : null}
                  <span className="cx-nw">
                    {m.replace(/^·\s*/, "")}
                    {pastille[i + 1]?.startsWith("·") ? " ·" : null}
                  </span>
                </Fragment>
              ))}
            </p>
            <Titre niveau={1} texte={titre} id="hero-heading" large />
            {appui ? <p className="cx-appui">{appui}</p> : null}
            {interet ? (
              <p className="cx-interet">
                <Picto nom="oeil" />
                <span>{interet}</span>
              </p>
            ) : null}
            <div className="cx-act">{actions}</div>
            <p className="cx-maj">
              <Picto nom="calendrier" />
              <span>{maj}</span>
            </p>
            {extra}
          </div>
          <div className="cx-vis-w">{visuel}</div>
        </div>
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

/**
 * Dernier écran : bande « nuit » de la maquette (titre safran, un seul bouton « Réserver un appel » du registre,
 * lien « Nous écrire »), jamais de durée.
 */
export function AppelFinal2027({ titre, depuis }: { titre: TexteAccent; depuis: string }) {
  return (
    <BandeauNuit
      titre={titre}
      appui="Parlons-en. Un échange, en visio ou par téléphone, gratuit et sans engagement."
    >
      <BoutonAppel depuis={depuis} />
      <Link href="/fr/contact" prefetch={false}>
        Une question ? Nous écrire
      </Link>
    </BandeauNuit>
  );
}
