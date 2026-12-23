/**
 * Illustration des états « annulé », « remplacé » et « introuvable » : le document à la loupe, comme la scène commune
 * `attestation`, mais SANS la coche verte, qui contredirait le bandeau. Décor seulement (le texte dit l'état), aux
 * jetons de la charte. SERVEUR, aucun JavaScript.
 */
import type { ReactNode } from "react";

export type EtatScene = "annule" | "remplace" | "introuvable";

const MOCHA = "var(--color-mocha)";
const PAPIER = "var(--color-paper)";
const TRAIT = { stroke: MOCHA, strokeWidth: 6, strokeLinejoin: "round" } as const;

const SIGNE: Readonly<Record<EtatScene, { fond: string; trait: string; dessin: ReactNode }>> = {
  annule: {
    fond: "var(--color-pep-framboise)",
    trait: PAPIER,
    dessin: <path d="M257 191l26 26M283 191l-26 26" />,
  },
  remplace: {
    fond: "var(--color-pep-safran)",
    trait: MOCHA,
    dessin: <path d="M252 204h34M273 190l14 14-14 14" />,
  },
  introuvable: {
    fond: "var(--color-terracotta)",
    trait: PAPIER,
    dessin: <path d="M259 194c0-15 23-15 23 0 0 9-12 9-12 18M270 223v.5" />,
  },
};

export function SceneStatut({ etat }: { etat: EtatScene }) {
  const { fond, trait, dessin } = SIGNE[etat];
  return (
    <svg
      className="us-scene"
      viewBox="0 0 400 320"
      width="400"
      height="320"
      aria-hidden="true"
      focusable="false"
    >
      <rect
        x="50"
        y="30"
        width="300"
        height="250"
        rx="40"
        fill="var(--color-pep-peche)"
        transform="rotate(4 200 155)"
      />
      <circle cx="78" cy="250" r="30" fill="var(--color-pep-safran)" />
      <g transform="rotate(-4 190 150)">
        <rect x="66" y="64" width="250" height="176" rx="14" fill={PAPIER} {...TRAIT} />
        <rect
          x="80"
          y="78"
          width="222"
          height="148"
          rx="8"
          fill="none"
          stroke="var(--color-sand-deep)"
          strokeWidth="3"
        />
        <rect x="132" y="102" width="118" height="8" rx="4" fill={MOCHA} />
        {[174, 150, 120].map((largeur, i) => (
          <rect
            key={largeur}
            x="104"
            y={130 + i * 18}
            width={largeur}
            height="8"
            rx="4"
            fill="var(--color-sand-deep)"
          />
        ))}
      </g>
      <path d="M310 246l44 44" stroke={MOCHA} strokeWidth="16" strokeLinecap="round" />
      <circle cx="270" cy="204" r="54" fill="var(--color-bg)" stroke={MOCHA} strokeWidth="8" />
      <circle cx="270" cy="204" r="36" fill={fond} />
      <g fill="none" stroke={trait} strokeWidth="8" strokeLinecap="round" strokeLinejoin="round">
        {dessin}
      </g>
    </svg>
  );
}
