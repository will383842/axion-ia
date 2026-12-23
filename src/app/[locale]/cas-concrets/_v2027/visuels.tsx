/**
 * Visuels d'ouverture propres à chaque gabarit (un parti pris par gain). SVG et HTML serveur, aucun chiffre inventé :
 * les seuls mots repris sont ceux du cas (ligne des comptes, gain). Couleurs par classes, jetons de la charte.
 */
import { NOM_GAIN } from "@/lib/cas-concrets/facettes";
import type { CasConcret } from "@/lib/cas-concrets/types";

import { PictoGain, Scene } from "./blocs";
import { LIBELLES } from "./textes";

/** Vitrine (chiffre d'affaires) : la scène dans une arche, une courbe tracée à la main, un cachet incliné. */
export function VisuelVitrine({ cas }: { cas: CasConcret }) {
  return (
    <figure className="cc-visuel cc-visuel--vitrine">
      <div className="cc-arche">
        <Scene cas={cas} />
      </div>
      <svg className="cc-courbe" viewBox="0 0 420 150" aria-hidden="true" focusable="false">
        <path d="M8 132c52-6 76-34 118-40s58 20 104-8 70-62 122-70" />
        <path d="M322 12l32 2-12 30" />
      </svg>
      <p className="cc-cachet" aria-hidden="true">
        <PictoGain gain={cas.gain_principal} />
        {NOM_GAIN[cas.gain_principal]}
      </p>
    </figure>
  );
}

/** Compte (marges) : un extrait de compte en papier, incliné, la ligne qui bouge passée au feutre. */
export function VisuelCompte({ cas }: { cas: CasConcret }) {
  return (
    <figure className="cc-visuel cc-visuel--compte">
      <div className="cc-cadre-scene">
        <Scene cas={cas} />
      </div>
      <div className="cc-extrait" aria-hidden="true">
        <p className="cc-extrait-h">{LIBELLES.extrait}</p>
        <span className="cc-extrait-l cc-extrait-l--1" />
        <span className="cc-extrait-l cc-extrait-l--2" />
        <p className="cc-extrait-f">{cas.ligne_des_comptes ?? NOM_GAIN[cas.gain_principal]}</p>
        <span className="cc-extrait-l cc-extrait-l--3" />
      </div>
    </figure>
  );
}

/** Équipe (charges de personnel) : plein cadre, l'équipe en silhouettes devant son planning. */
export function VisuelEquipe({ cas }: { cas: CasConcret }) {
  return (
    <figure className="cc-visuel cc-visuel--equipe">
      <Scene cas={cas} />
      <svg className="cc-planning" viewBox="0 0 300 96" aria-hidden="true" focusable="false">
        <rect width="300" height="96" rx="14" className="cc-pl-fond" />
        {[0, 1, 2].map((l) =>
          [0, 1, 2, 3, 4, 5].map((c) => (
            <rect
              key={`${l}-${c}`}
              x={14 + c * 46}
              y={12 + l * 26}
              width="40"
              height="20"
              rx="6"
              className={
                (l * 5 + c * 3) % 4 === 0
                  ? "cc-pl-on"
                  : (l + c) % 3 === 0
                    ? "cc-pl-mi"
                    : "cc-pl-off"
              }
            />
          )),
        )}
      </svg>
      <svg className="cc-silhouettes" viewBox="0 0 260 90" aria-hidden="true" focusable="false">
        {[30, 95, 165, 230].map((x, i) => (
          <g key={x} className={`cc-sil cc-sil--${i % 3}`}>
            <circle cx={x} cy="26" r="17" />
            <path d={`M${x - 28} 90q0-48 28-48q28 0 28 48z`} />
          </g>
        ))}
      </svg>
    </figure>
  );
}

/** Journée (productivité) : la journée de travail en frise de créneaux, la scène qui déborde. */
export function VisuelJournee({ cas }: { cas: CasConcret }) {
  return (
    <figure className="cc-visuel cc-visuel--journee">
      <div className="cc-deborde">
        <Scene cas={cas} />
      </div>
      <svg className="cc-frise" viewBox="0 0 420 70" aria-hidden="true" focusable="false">
        <path d="M10 56h400" className="cc-fr-axe" />
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
          <rect
            key={i}
            x={12 + i * 50}
            y={i % 3 === 1 ? 8 : 22}
            width="42"
            height={i % 3 === 1 ? 42 : 28}
            rx="9"
            className={i % 3 === 1 ? "cc-fr-on" : i % 2 === 0 ? "cc-fr-mi" : "cc-fr-off"}
          />
        ))}
      </svg>
    </figure>
  );
}

/** Tableau (rentabilité) : un tableau de bord en tuiles de tailles inégales, la scène dans la grande tuile. */
export function VisuelTableau({ cas }: { cas: CasConcret }) {
  return (
    <figure className="cc-visuel cc-visuel--tableau">
      <div className="cc-tb cc-tb--scene">
        <Scene cas={cas} />
      </div>
      <div className="cc-tb cc-tb--gain" aria-hidden="true">
        <PictoGain gain={cas.gain_principal} />
        <span>{NOM_GAIN[cas.gain_principal]}</span>
      </div>
      <div className="cc-tb cc-tb--barres" aria-hidden="true">
        <svg viewBox="0 0 120 80" aria-hidden="true" focusable="false">
          <rect x="8" y="46" width="18" height="28" rx="5" className="cc-b1" />
          <rect x="36" y="34" width="18" height="40" rx="5" className="cc-b2" />
          <rect x="64" y="20" width="18" height="54" rx="5" className="cc-b3" />
          <rect x="92" y="8" width="18" height="66" rx="5" className="cc-b4" />
        </svg>
      </div>
      {cas.ligne_des_comptes ? (
        <div className="cc-tb cc-tb--ligne" aria-hidden="true">
          <span>{cas.ligne_des_comptes}</span>
        </div>
      ) : null}
    </figure>
  );
}
