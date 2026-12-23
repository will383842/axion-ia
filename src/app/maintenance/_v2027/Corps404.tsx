/**
 * Corps de la 404 v2027 (maquette `39-isolees-erreurs-landings/maquette-404.html`) : composant SERVEUR, aucun JavaScript
 * client. Le champ de recherche est un formulaire GET natif. Le statut HTTP ne dépend pas de ce corps.
 * Style : `public/refonte/pages/erreur.css`, tout sous `.p27`. Pictogrammes : ceux de la maquette, décoratifs.
 */
import Link from "next/link";
import type { ReactNode } from "react";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { classeEvenementAppel } from "@/lib/appel/evenement-appel";

import {
  ACCUEIL_404,
  APPUI_404,
  CHEMINS_404,
  CLE_ERREUR,
  ECRIRE_404,
  H1_404,
  PUCE_404,
  RECHERCHE_404,
  TITRE_CHEMINS,
  type Picto404,
} from "./contenu-2027";

function Picto({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {children}
    </svg>
  );
}

const LOUPE = (
  <Picto>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </Picto>
);
const FLECHE = (
  <Picto>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </Picto>
);

/** Pictogrammes des quatre chemins (tracés de la maquette ; le point d'accent porte la classe `err-pt`). */
const PICTOS: Record<Picto404, ReactNode> = {
  journee: (
    <Picto>
      <path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2H17M7 21H5a2 2 0 0 1-2-2v-2" />
      <circle cx="12" cy="12" r="3.5" />
    </Picto>
  ),
  formations: (
    <Picto>
      <path d="M22 10 12 5 2 10l10 5 10-5Z M6 12v5c3 2 9 2 12 0v-5" />
    </Picto>
  ),
  appel: (
    <Picto>
      <rect x="4" y="5" width="16" height="15" rx="2" />
      <path d="M4 10h16M8.5 3v4M15.5 3v4" />
      <circle className="err-pt" cx="15" cy="15" r="2" />
    </Picto>
  ),
  ecrire: (
    <Picto>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M3.5 7l8.5 6 8.5-6" />
      <circle className="err-pt" cx="18.5" cy="17" r="2" />
    </Picto>
  ),
};

export function Corps404_2027() {
  return (
    <CadrePage2027 cle={CLE_ERREUR}>
      <FeuillePage2027 cle={CLE_ERREUR} />
      <section className="err-404" aria-labelledby="erreur-titre">
        <div className="p27-in err-hero">
          <p className="err-puce">{PUCE_404}</p>
          <div className="err-num" aria-hidden="true">
            4<span className="err-o" />4
          </div>
          <h1 className="p27-h p27-h--1" id="erreur-titre">
            {H1_404.avant}
            <span className="err-soul">
              <em className="p27-acc">{H1_404.accent}</em>
              <svg viewBox="0 0 200 14" preserveAspectRatio="none" aria-hidden="true">
                <path d="M3 9C30 3 60 12 100 6S170 4 197 8" vectorEffect="non-scaling-stroke" />
              </svg>
            </span>
          </h1>
          <p className="err-appui">{APPUI_404}</p>
          <form className="err-form" role="search" action={RECHERCHE_404.action} method="get">
            <span className="err-loupe">{LOUPE}</span>
            <input
              type="search"
              name="q"
              enterKeyHint="search"
              aria-label={RECHERCHE_404.libelle}
              placeholder={RECHERCHE_404.indice}
            />
            <button type="submit" aria-label={RECHERCHE_404.bouton}>
              {FLECHE}
              <span className="err-form-t">{RECHERCHE_404.bouton}</span>
            </button>
          </form>
          <div className="err-act">
            <Link className="p27-btn" href={ACCUEIL_404.href} prefetch={false}>
              {ACCUEIL_404.libelle}
            </Link>
            <Link className="err-contour" href={ECRIRE_404.href} prefetch={false}>
              {ECRIRE_404.libelle}
            </Link>
          </div>
        </div>
      </section>
      <Section fond="sable" etiquette="erreur-chemins">
        <Titre niveau={2} texte={TITRE_CHEMINS} id="erreur-chemins" />
        <ul className="err-tuiles">
          {CHEMINS_404.map((c) => (
            <li key={c.href}>
              <Link
                className={`err-tuile ${c.depuis ? classeEvenementAppel(c.depuis) : ""}`.trim()}
                href={c.href}
                prefetch={false}
              >
                <span className="err-pic">{PICTOS[c.picto]}</span>
                <b>{c.libelle}</b>
              </Link>
            </li>
          ))}
        </ul>
      </Section>
    </CadrePage2027>
  );
}
