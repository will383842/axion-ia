/**
 * Visuels propres à « Demande de devis » v2027 et à sa confirmation. Composants serveur, aucun JavaScript.
 * Styles : `public/refonte/pages/demande-devis.css` (classes `dv-*`, jetons de la charte seulement).
 * Aucun montant n'est écrit : les lignes du devis sont des traits, le total reste à établir (« sur devis »).
 */
import type { ReactNode } from "react";

/** La feuille de devis qui s'écrit : deux feuilles inclinées, trois lignes, un total, une pastille « sur mesure ». */
export function FeuilleDevis(): ReactNode {
  return (
    <figure className="dv-fig" aria-hidden="true">
      <span className="dv-dos" />
      <span className="dv-feuille">
        <span className="dv-entete">
          <b>Devis</b>
          <i />
        </span>
        <span className="dv-ligne dv-ligne--1">
          <i />
          <i />
        </span>
        <span className="dv-ligne dv-ligne--2">
          <i />
          <i />
        </span>
        <span className="dv-ligne dv-ligne--3">
          <i />
          <i />
        </span>
        <span className="dv-total">
          <b>Total HT</b>
          <i />
        </span>
      </span>
      <span className="dv-sceau">sur mesure</span>
      <svg className="dv-crayon" viewBox="0 0 120 120" width="120" height="120" focusable="false">
        <path className="dv-c-corps" d="M22 84 78 28l14 14-56 56z" />
        <path className="dv-c-bout" d="m78 28 9-9a8 8 0 0 1 11 0l3 3a8 8 0 0 1 0 11l-9 9z" />
        <path className="dv-c-mine" d="M22 84 16 104l20-6z" />
      </svg>
    </figure>
  );
}

/** Enveloppe ouverte d'où sort l'accusé de réception (confirmation). */
export function EnveloppeRecue(): ReactNode {
  return (
    <svg
      className="dv-env"
      viewBox="0 0 240 200"
      width="240"
      height="200"
      aria-hidden="true"
      focusable="false"
    >
      <rect className="dv-e-lettre" x="44" y="14" width="152" height="120" rx="12" />
      <path className="dv-e-trait" d="M66 44h78M66 62h108M66 80h60" />
      <circle className="dv-e-rond" cx="166" cy="92" r="24" />
      <path className="dv-e-coche" d="m155 92 8 8 15-16" />
      <path
        className="dv-e-fond"
        d="M20 92 120 150 220 92v84a12 12 0 0 1-12 12H32a12 12 0 0 1-12-12z"
      />
      <path className="dv-e-pli" d="M20 188 96 136M220 188l-76-52" />
    </svg>
  );
}
