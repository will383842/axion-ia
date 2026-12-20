/**
 * Corps de la maintenance v2027 : SERVEUR, sans JavaScript client (le bouton « Réessayer » est un lien vers l'accueil
 * (le site y répond dès la fin de l'intervention ; la maquette utilisait `location.reload()`)). Aucune durée promise. Statut inchangé (page statique, comme l'ancienne ;
 * le 503 avec `Retry-After` reste à poser à la bascule).
 */
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { Titre } from "@/components/pages-2027/socle/Titre";

import {
  APPUI_MAINTENANCE,
  CLE_ERREUR,
  H1_MAINTENANCE,
  PUCE_MAINTENANCE,
  REESSAYER,
  URGENCE,
} from "./contenu-2027";

export function CorpsMaintenance2027() {
  return (
    <CadrePage2027 cle={CLE_ERREUR}>
      <FeuillePage2027 cle={CLE_ERREUR} />
      <header className="err-tun" data-chrome="entete-tunnel">
        <div className="p27-in err-tun-row">
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- document autonome */}
          <a className="err-logo" href="/fr" aria-label="Axion-IA.com, accueil">
            {/* eslint-disable-next-line @next/next/no-img-element -- logo de marque, document autonome */}
            <img src="/logo-axion-ia-rectangle-clair.png" alt="" height="44" />
          </a>
        </div>
      </header>
      <main className="err-plein">
        <div className="err-hero">
          <p className="err-puce">{PUCE_MAINTENANCE}</p>
          <svg
            className="err-vis"
            viewBox="0 0 240 180"
            width="240"
            height="180"
            aria-hidden="true"
            focusable="false"
          >
            <circle className="err-vis-fond" cx="120" cy="92" r="74" />
            <g transform="translate(120 92) rotate(-35)">
              <rect className="err-vis-manche" x="-8" y="-52" width="16" height="104" rx="8" />
              <circle className="err-vis-tete" cy="-54" r="22" />
              <rect className="err-vis-fond" x="-8" y="-82" width="16" height="22" />
            </g>
            <circle className="err-vis-pt" cx="62" cy="140" r="16" />
            <circle className="err-vis-ctr" cx="62" cy="140" r="6" />
          </svg>
          <Titre niveau={1} texte={H1_MAINTENANCE} />
          <p className="err-appui">{APPUI_MAINTENANCE}</p>
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- document autonome : lien natif, sans JavaScript client */}
          <a className="p27-btn" href="/fr">
            {REESSAYER}
            <svg
              className="err-fl"
              viewBox="0 0 24 24"
              width="20"
              height="20"
              aria-hidden="true"
              focusable="false"
            >
              <path
                d="M5 12h14M13 6l6 6-6 6"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </a>
          <p className="err-urgence">
            {URGENCE.texte} <a href={`mailto:${URGENCE.mail}`}>{URGENCE.mail}</a>
          </p>
        </div>
      </main>
      <footer className="err-pied" data-chrome="pied-tunnel" aria-label="Pied de page">
        <div className="p27-in">
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- document autonome */}
          <a className="err-logo" href="/fr" aria-label="Axion-IA.com, accueil">
            {/* eslint-disable-next-line @next/next/no-img-element -- logo de marque, document autonome */}
            <img src="/logo-axion-ia-rectangle-clair.png" alt="" height="33" />
          </a>
          <ul>
            <li>
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- document autonome */}
              <a href="/fr/mentions-legales">Mentions légales</a>
            </li>
            <li>
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- document autonome */}
              <a href="/fr/politique-confidentialite">Confidentialité</a>
            </li>
            <li>
              <a href={`mailto:${URGENCE.mail}`}>{URGENCE.mail}</a>
            </li>
          </ul>
        </div>
      </footer>
    </CadrePage2027>
  );
}
