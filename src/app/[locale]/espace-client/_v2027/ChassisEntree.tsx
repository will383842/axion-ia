/**
 * Écrans d'entrée de l'espace client (maquette `53-espace-client`) : deux moitiés, brique avec un dessin, ivoire avec
 * le texte. Variante PROPRE à l'espace client du `ChassisJeton` du portail stagiaire, dont les pièces ne changent pas.
 * SERVEUR, aucun JavaScript ajouté.
 */
import Image from "next/image";
import type { ReactNode } from "react";

import { FeuilleNav2027 } from "@/components/nav/v2027/FeuilleNav2027";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";

import { Sprite } from "../../portail/_v2027/icones";

/** En constantes : liens simples, la garde de l'espace client interdit `next/link`. */
const SITE = "/fr";
const CONTACT = "/fr/contact";
const CONFIDENTIALITE = "/fr/politique-confidentialite";

/** Décor seul : la porte de l'espace, aux couleurs des cartes. */
function Porte() {
  return (
    <svg viewBox="0 0 460 420" aria-hidden="true" focusable="false">
      <circle className="d-fond" cx="230" cy="215" r="195" />
      <circle className="d-safran" cx="392" cy="70" r="36" />
      <rect className="d-ivoire" x="70" y="96" width="320" height="236" rx="22" />
      <path className="d-mocha" d="M70 118a22 22 0 0 1 22-22h54v236H92a22 22 0 0 1-22-22Z" />
      <rect className="d-ivoire" x="86" y="118" width="44" height="22" rx="7" />
      <rect className="d-braise" x="86" y="158" width="44" height="14" rx="6" />
      <rect className="d-gris" x="86" y="184" width="44" height="10" rx="5" />
      <rect className="d-gris" x="86" y="206" width="44" height="10" rx="5" />
      <rect className="d-brique" x="166" y="120" width="204" height="74" rx="14" />
      <rect className="d-blanc" x="184" y="138" width="86" height="12" rx="6" />
      <rect className="d-safran" x="184" y="162" width="58" height="16" rx="8" />
      <rect className="d-or" x="166" y="210" width="60" height="96" rx="12" />
      <rect className="d-prune" x="238" y="210" width="60" height="96" rx="12" />
      <rect className="d-vertc" x="310" y="210" width="60" height="96" rx="12" />
    </svg>
  );
}

export function ChassisEntree({ children }: { children: ReactNode }) {
  return (
    // `cle="portail"` : comme avant, mêmes éléments du site masqués sur ces pages à lien personnel.
    <CadrePage2027 cle="portail">
      <FeuillePage2027 cle="espaces-connectes" />
      <FeuillePage2027 cle="espace-client" />
      <FeuilleNav2027 />
      <div className="esp">
        <Sprite />
        <div className="sh sh-entree">
          <a className="skip" href="#contenu">
            Aller au contenu
          </a>
          <div className="en-g">
            <Porte />
          </div>
          <div className="en-d">
            <header className="en-marque">
              <a className="logo-l" href={SITE} aria-label="Axion-IA.com, accueil">
                <Image
                  className="logo-img"
                  src="/images/axion-ia-logo-vectoriel-couleur.svg"
                  alt=""
                  width={150}
                  height={63}
                  unoptimized
                  priority
                />
              </a>
              <span className="hd-lbl">Espace client</span>
            </header>
            <div className="mn" id="contenu" tabIndex={-1}>
              {children}
            </div>
            <footer className="ft">
              <p className="ft-q">
                Une question ? <a href={CONTACT}>Nous écrire.</a>
              </p>
              <nav className="ft-l" aria-label="Informations légales">
                <a href={CONTACT}>Nous écrire</a>
                <a href={CONFIDENTIALITE}>Confidentialité</a>
              </nav>
              <p className="ft-c">
                © <span className="nw">Axion-IA.com</span> · Espace privé, non référencé
              </p>
            </footer>
          </div>
        </div>
      </div>
    </CadrePage2027>
  );
}
