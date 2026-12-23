/**
 * Premiers écrans de la FAQ par sujet (passe qualité du 22/12/2026) : `/fr/faq/par-thematique` (le classeur à
 * onglets : un onglet par sujet) et `/fr/faq/par-thematique/<sujet>` (la pile des questions posées, sous son compteur).
 * Fond ivoire à halo pêche, un seul bouton brique. « En bref » passe sous le premier écran, toujours visible.
 * Composants SERVEUR, aucun JavaScript client.
 */
import type { ReactNode } from "react";

import { FilAriane } from "@/components/pages-2027/socle/FilAriane";

const MARQUE = "Axion-IA.com";

/** Le nom de la marque ne se coupe jamais au trait d'union. */
function sansCoupure(texte: string): ReactNode {
  const morceaux = texte.split(MARQUE);
  if (morceaux.length === 1) return texte;
  return morceaux.map((m, i) => (
    <span key={i}>
      {i > 0 ? <span className="fh-nb">{MARQUE}</span> : null}
      {m}
    </span>
  ));
}

/** Titre d'un sujet : la fin (après les deux-points, ou après « Questions sur ») passe en accent. */
export function TitreSujet({ texte }: { texte: string }) {
  const deuxPoints = texte.indexOf(" : ");
  const amorce = "Questions sur ";
  let avant = texte;
  let accent = "";
  let colle = "";
  if (deuxPoints > 0) {
    // Le dernier mot reste collé aux deux-points : jamais de « : » seul en début de ligne.
    const debut = texte.slice(0, deuxPoints);
    const coupe = debut.lastIndexOf(" ") + 1;
    avant = debut.slice(0, coupe);
    colle = `${debut.slice(coupe)} :`;
    accent = texte.slice(deuxPoints + 3);
  } else if (texte.startsWith(amorce)) {
    avant = amorce;
    accent = texte.slice(amorce.length);
  }
  return (
    <h1 id="hero-heading" className="p27-h p27-h--1">
      {sansCoupure(avant)}
      {colle ? <span className="fh-nb">{colle}</span> : null}
      {colle ? " " : null}
      {accent ? <em className="p27-acc">{sansCoupure(accent)}</em> : null}
    </h1>
  );
}

export function HerosSujet({
  fil,
  haut,
  titre,
  appui,
  actions,
  visuel,
  variante,
}: {
  fil: ReadonlyArray<{ nom: string; href: string }>;
  haut?: ReactNode;
  titre: ReactNode;
  appui: ReactNode;
  actions: ReactNode;
  visuel: ReactNode;
  variante: "sujet" | "sujets";
}) {
  return (
    <section className={`fh-hero fh-hero--${variante}`} aria-labelledby="hero-heading">
      <div className="p27-in fh-g">
        <div className="fh-t">
          <FilAriane items={fil} />
          {haut}
          {titre}
          <p className="fh-appui">{appui}</p>
          <div className="fh-act">{actions}</div>
        </div>
        <div className="fh-v" aria-hidden="true">
          {visuel}
        </div>
      </div>
    </section>
  );
}

/** Bande « En bref » sous le premier écran : texte citable (norme N10), date, liens d'appoint. */
export function BandeBref({ children, bas }: { children: ReactNode; bas: ReactNode }) {
  return (
    <div className="fh-bande">
      <div className="p27-in fh-bande-in">
        <div className="fh-bref">
          <b>En bref</b>
          <p className="fq-bref" data-en-bref>
            {children}
          </p>
        </div>
        <div className="fh-bas">{bas}</div>
      </div>
    </div>
  );
}
