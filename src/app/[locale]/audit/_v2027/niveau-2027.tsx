/**
 * Pièces propres aux pages « niveau », « demande » et « prix » de l'Audit IA v2027 (serveur seulement) :
 * illustration de héros, formule sous le bouton d'appel, mise à jour au 19 décembre, appel final illustré
 * (maquette : section « nuit » + `nuit-d.svg` / `nuit-m.svg`) et « Une question ? Nous écrire ».
 * Fichier à part : le hub partage `composants.tsx` et `contenu-2027.ts` et n'est pas modifié par ce lot.
 */
import type { ReactNode } from "react";
import Link from "next/link";

import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { Titre } from "@/components/pages-2027/socle/Titre";
import type { TexteAccent } from "@/components/pages-2027/socle/texte";

export const DATE_MAJ_19_ISO = "2026-12-19";
export const DATE_MAJ_19_LISIBLE = "19 décembre 2026";

/** Formule de la maquette : « gratuit et sans engagement » (le composant du socle, gelé, écrit « gratuit, sans engagement »). */
export const ECHANGE_GRATUIT = "Un échange, en visio ou par téléphone, gratuit et sans engagement.";

const DOSSIER_VISUELS = "/refonte/pages/audit";

/** Bouton d'appel + formule de la maquette (sans la micro-ligne du socle). */
export function AppelHero({ depuis }: { depuis: string }) {
  return (
    <div className="au-act">
      <BoutonAppel depuis={depuis} />
      <p className="p27-micro au-micro">{ECHANGE_GRATUIT}</p>
    </div>
  );
}

export function MiseAJour19() {
  return (
    <p className="au-maj">
      Page mise à jour le <time dateTime={DATE_MAJ_19_ISO}>{DATE_MAJ_19_LISIBLE}</time> ·{" "}
      <Link href="/fr/equipe/williams" prefetch={false}>
        Williams Jullin
      </Link>
      , fondateur d’Axion-IA.com
    </p>
  );
}

/** Illustration de héros `carte-*.svg` de la maquette, décorative ; `sur` = bloc posé en bas à droite (prix). */
export function VisuelHero({
  fichier,
  sur,
}: {
  fichier: "carte-audit.svg" | "carte-journee-ia.svg";
  sur?: ReactNode;
}) {
  return (
    <figure className={`au-vis ${sur ? "au-vis--sur" : ""}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- SVG statique de la maquette, dimensions réservées */}
      <img
        src={`${DOSSIER_VISUELS}/${fichier}`}
        alt=""
        aria-hidden="true"
        width="480"
        height="320"
        decoding="async"
        fetchPriority="high"
      />
      {sur}
    </figure>
  );
}

/** Appel final illustré de la maquette (section nuit, bouton clair, « Nous écrire », deux liens, fenêtre SVG). */
export function FinIllustree({
  titre,
  liens,
  depuis,
}: {
  titre: TexteAccent;
  liens: ReadonlyArray<{ nom: string; href: string }>;
  depuis: string;
}) {
  return (
    <section className="au-nuit" id="appel-final" aria-labelledby="t-fin">
      <div className="p27-in au-nuit-in">
        <Titre niveau={2} texte={titre} id="t-fin" />
        <p className="au-nuit-st">Parlons-en. {ECHANGE_GRATUIT}</p>
        <div className="au-nuit-act">
          <BoutonAppel depuis={depuis} />
          <Link className="au-nuit-ecrire" href="/fr/contact" prefetch={false}>
            Une question{"\u202f"}? Nous écrire
          </Link>
        </div>
        <nav className="au-nuit-liens" aria-label="Pour aller plus loin">
          {liens.map((l) => (
            <Link key={l.href} href={l.href} prefetch={false}>
              {l.nom}
            </Link>
          ))}
        </nav>
      </div>
      <picture>
        <source
          media="(max-width:767px)"
          srcSet={`${DOSSIER_VISUELS}/nuit-m.svg`}
          width="390"
          height="200"
        />
        <img
          className="au-nuit-fen"
          src={`${DOSSIER_VISUELS}/nuit-d.svg`}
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
