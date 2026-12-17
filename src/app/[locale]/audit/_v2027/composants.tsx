/**
 * Pièces communes des pages d'Audit IA v2027 (serveur seulement) : mise à jour, texte citable, carte lien, fin de page.
 */
import Link from "next/link";

import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import type { TexteAccent } from "@/components/pages-2027/socle/texte";

import { DATE_MAJ_ISO, DATE_MAJ_LISIBLE } from "./contenu-2027";
import { Fleche } from "./visuels";

/** Mise à jour de la page : la date change seulement avec le contenu. */
export function MiseAJour() {
  return (
    <p className="au-maj">
      Page mise à jour le <time dateTime={DATE_MAJ_ISO}>{DATE_MAJ_LISIBLE}</time> ·{" "}
      <Link href="/fr/equipe/williams" prefetch={false}>
        Williams Jullin
      </Link>
      , fondateur d’Axion-IA.com
    </p>
  );
}

/** Texte citable (GEO) : toujours visible, sans JavaScript. */
export function EnBref({ titre, texte }: { titre: string; texte: string }) {
  return (
    <div className="au-bref">
      <p className="au-bref-t">{titre}</p>
      <p data-en-bref>{texte}</p>
    </div>
  );
}

export function Carte({
  href,
  k,
  titre,
  texte,
  fond,
}: {
  href: string;
  k?: string;
  titre: string;
  texte: string;
  fond?: string;
}) {
  return (
    <div className={`au-carte-lien${fond ? ` au-carte-lien--${fond}` : ""}`}>
      {k ? <span className="au-carte-k">{k}</span> : null}
      <h3 className="au-carte-t">
        <Link href={href} prefetch={false} className="au-cov">
          {titre}
        </Link>
      </h3>
      <p>{texte}</p>
      <span className="au-carte-go" aria-hidden="true">
        <Fleche />
      </span>
    </div>
  );
}

export function Fin({
  titre,
  liens,
  depuis,
}: {
  titre: TexteAccent;
  liens: ReadonlyArray<{ nom: string; href: string }>;
  depuis: string;
}) {
  return (
    <Section id="fin" etiquette="t-fin">
      <div className="au-fin">
        <Titre niveau={2} texte={titre} id="t-fin" />
        <BoutonAppel depuis={depuis} micro />
        <nav className="au-liens" aria-label="Pour aller plus loin">
          {liens.map((l) => (
            <Link key={l.href} href={l.href} prefetch={false}>
              {l.nom}
            </Link>
          ))}
        </nav>
      </div>
    </Section>
  );
}
