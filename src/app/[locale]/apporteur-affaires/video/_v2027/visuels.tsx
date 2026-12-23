/**
 * Visuels de la page vidéo des apporteurs v2027 (« le film ») : la scène projetée quand le film n'est pas encore
 * posé, et les pictogrammes. SVG en ligne, couleurs par classes (jetons dans la feuille), tout en `aria-hidden`.
 */
import type { ReactNode } from "react";

/** La scène de l'écran : vous, le dirigeant que vous connaissez, et le trajet qui les relie. Aucun texte. */
export function ScenePresentation() {
  return (
    <svg className="avd-scene" viewBox="0 0 480 300" aria-hidden="true" focusable="false">
      <rect className="avd-sc-fond" width="480" height="300" />
      <circle className="avd-sc-soleil" cx="404" cy="46" r="74" />
      <path className="avd-sc-trajet" d="M128 150C180 92 300 92 352 150" />
      <path className="avd-sc-corps-a" d="M52 300v-58a58 58 0 0 1 116 0v58z" />
      <circle className="avd-sc-tete-a" cx="110" cy="138" r="30" />
      <path className="avd-sc-corps-b" d="M312 300v-58a58 58 0 0 1 116 0v58z" />
      <circle className="avd-sc-tete-b" cx="370" cy="138" r="30" />
      <circle className="avd-sc-pont" cx="240" cy="108" r="34" />
      <path className="avd-sc-fleche" d="M226 108h28M244 97l11 11-11 11" />
      <path className="avd-sc-vague" d="M206 252q9-9 18 0t18 0 18 0 18 0" />
    </svg>
  );
}

const TRAIT = {
  fill: "none",
  strokeWidth: 3,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

function Picto({ children }: { children: ReactNode }) {
  return (
    <svg className="avd-picto" viewBox="0 0 48 48" aria-hidden="true" focusable="false" {...TRAIT}>
      {children}
    </svg>
  );
}

export const COCHE = (
  <Picto>
    <path d="M11 25l9 9 17-20" />
  </Picto>
);

export const CROIX = (
  <Picto>
    <path d="M14 14l20 20M34 14L14 34" />
  </Picto>
);

/** Une vue par étape : présenter, nous faisons le reste, la commission. */
export const VUES_ETAPES: readonly ReactNode[] = [
  <Picto key="presenter">
    <circle cx="15" cy="17" r="6" />
    <circle cx="33" cy="17" r="6" />
    <path d="M5 38a10 10 0 0 1 20 0M23 38a10 10 0 0 1 20 0" />
  </Picto>,
  <Picto key="reste">
    <rect x="8" y="9" width="32" height="30" rx="6" />
    <path d="M15 19h18M15 26h18M15 33h10" />
  </Picto>,
  <Picto key="commission">
    <circle cx="24" cy="24" r="16" />
    <path d="M29 18a7 7 0 1 0 0 12M15 22h11M15 27h11" />
  </Picto>,
];

/** Une vue par preuve : catalogue, commission sur facture, échange, lien personnel. */
export const PICTOS_PREUVES = {
  catalogue: (
    <Picto>
      <path d="M8 11h13a4 4 0 0 1 4 4v24a4 4 0 0 0-4-4H8zM40 11H27a4 4 0 0 0-4 4" />
      <path d="M25 39a4 4 0 0 1 4-4h11V11" />
    </Picto>
  ),
  commission: (
    <Picto>
      <path d="M12 6h24v36l-6-4-6 4-6-4-6 4z" />
      <path d="M18 16h12M18 24h12" />
    </Picto>
  ),
  echange: (
    <Picto>
      <path d="M8 10h32v22H22l-9 8v-8H8z" />
      <path d="M16 19h16M16 25h9" />
    </Picto>
  ),
  espace: (
    <Picto>
      <path d="M20 28a8 8 0 0 0 11 0l7-7a8 8 0 0 0-11-11l-3 3" />
      <path d="M28 20a8 8 0 0 0-11 0l-7 7a8 8 0 0 0 11 11l3-3" />
    </Picto>
  ),
} as const;
