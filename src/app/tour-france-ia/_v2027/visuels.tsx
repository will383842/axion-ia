/**
 * Dessins du Tour France IA v2027 : « l'itinéraire ». La carte est LA carte de France du site
 * (`FondFranceSombre`, réutilisée telle quelle, jamais modifiée) ; cette page ne dessine par-dessus que le trajet et
 * ses étapes, dans le même repère (`projeter`). SVG serveur, aucun JavaScript. Couleurs : classes `tf-s-*` (jetons,
 * `public/refonte/pages/landing-tour.css`).
 */
import type { ReactNode } from "react";

import { FondFranceSombre } from "@/components/carte-france/CarteFranceUnique";
import { HAUTEUR_CARTE, LARGEUR_CARTE, projeter } from "@/lib/equipe/geo";

/** Étapes du trajet dessiné (latitude, longitude) : un tour du pays, sans nom affiché (décor). */
const TRAJET: ReadonlyArray<readonly [number, number]> = [
  [50.63, 3.06],
  [48.86, 2.35],
  [47.22, -1.55],
  [44.84, -0.58],
  [43.6, 1.44],
  [43.3, 5.37],
  [45.76, 4.84],
  [48.58, 7.75],
];
/** L'étape mise en avant (« votre ville ») : la cinquième du trajet. */
const INDICE_ETAPE = 4;

export function CarteItineraire({ alt, billet }: { alt: string; billet: ReactNode }) {
  const points = TRAJET.flatMap(([lat, lon]) => {
    const p = projeter(lat, lon);
    return p ? [p] : [];
  });
  const trace = points.map((p, i) => `${i === 0 ? "M" : "L"}${p.x} ${p.y}`).join(" ");
  const etape = points[INDICE_ETAPE];
  return (
    <div className="tf-carte" role="img" aria-label={alt}>
      <FondFranceSombre className="tf-carte-fond" />
      <svg
        className="tf-carte-trajet"
        viewBox={`0 0 ${LARGEUR_CARTE} ${HAUTEUR_CARTE}`}
        aria-hidden="true"
        focusable="false"
      >
        <path className="tf-s-trajet" d={trace} />
        {points.map((p, i) =>
          i === INDICE_ETAPE ? null : (
            <circle key={`${p.x}-${p.y}`} className="tf-s-arret" cx={p.x} cy={p.y} r="15" />
          ),
        )}
        {etape ? (
          <g>
            <circle className="tf-s-halo" cx={etape.x} cy={etape.y} r="54" />
            <circle className="tf-s-etape" cx={etape.x} cy={etape.y} r="26" />
          </g>
        ) : null}
      </svg>
      {etape ? (
        <div
          className="tf-billet"
          aria-hidden="true"
          style={{
            left: `${(etape.x / LARGEUR_CARTE) * 100}%`,
            top: `${(etape.y / HAUTEUR_CARTE) * 100}%`,
          }}
        >
          {billet}
        </div>
      ) : null}
    </div>
  );
}

function Scene({ children }: { children: ReactNode }) {
  return (
    <svg
      className="tf-scene"
      viewBox="0 0 320 190"
      width="320"
      height="190"
      aria-hidden="true"
      focusable="false"
      xmlns="http://www.w3.org/2000/svg"
    >
      {children}
    </svg>
  );
}

/** Les trois temps, en entreprise : la visio, l'audit devant les chiffres, l'équipe formée. */
export const SCENES_TOUR: ReadonlyArray<ReactNode> = [
  // 1. La visio : un écran, deux visages.
  <Scene key="1">
    <rect className="tf-s-peche" width="320" height="190" rx="22" />
    <rect className="tf-s-mocha" x="58" y="26" width="204" height="124" rx="14" />
    <rect className="tf-s-ivoire" x="68" y="36" width="88" height="104" rx="8" />
    <rect className="tf-s-vert-doux" x="164" y="36" width="88" height="104" rx="8" />
    <circle className="tf-s-peau" cx="112" cy="78" r="18" />
    <path className="tf-s-brique" d="M82 140q0-38 30-38t30 38z" />
    <circle className="tf-s-peau2" cx="208" cy="78" r="18" />
    <path className="tf-s-vert" d="M178 140q0-38 30-38t30 38z" />
    <rect className="tf-s-mocha" x="130" y="150" width="60" height="12" />
    <rect className="tf-s-mocha" x="104" y="160" width="112" height="10" rx="5" />
  </Scene>,
  // 2. L'audit chez vous : le dirigeant et un tableau de chiffres (marge, charges).
  <Scene key="2">
    <rect className="tf-s-or-doux" width="320" height="190" rx="22" />
    <rect className="tf-s-blanc" x="118" y="24" width="178" height="124" rx="12" />
    <rect className="tf-s-trait" x="132" y="40" width="70" height="10" rx="5" />
    <rect className="tf-s-brique" x="136" y="98" width="22" height="36" rx="4" />
    <rect className="tf-s-safran" x="168" y="80" width="22" height="54" rx="4" />
    <rect className="tf-s-vert" x="200" y="62" width="22" height="72" rx="4" />
    <path className="tf-s-courbe" d="M236 118l16-22 14 10 18-34" />
    <circle className="tf-s-peau" cx="66" cy="86" r="22" />
    <path className="tf-s-mocha" d="M26 190q0-74 40-74t40 74z" />
    <path className="tf-s-bras" d="M92 132l30-22" />
  </Scene>,
  // 3. Votre équipe formée : trois personnes, un écran partagé.
  <Scene key="3">
    <rect className="tf-s-vert-doux" width="320" height="190" rx="22" />
    <rect className="tf-s-mocha" x="92" y="20" width="136" height="76" rx="10" />
    <rect className="tf-s-ivoire" x="100" y="28" width="120" height="60" rx="5" />
    <path className="tf-s-courbe" d="M112 74l22-18 18 10 26-26 22 12" />
    <circle className="tf-s-peau" cx="72" cy="128" r="18" />
    <path className="tf-s-brique" d="M40 190q0-46 32-46t32 46z" />
    <circle className="tf-s-peau2" cx="160" cy="124" r="18" />
    <path className="tf-s-safran" d="M128 190q0-50 32-50t32 50z" />
    <circle className="tf-s-peau" cx="248" cy="128" r="18" />
    <path className="tf-s-vert" d="M216 190q0-46 32-46t32 46z" />
  </Scene>,
];

/** La route qui relie les trois temps (décor, ordinateur seulement). */
export function Route() {
  return (
    <svg
      className="tf-route"
      viewBox="0 0 1000 120"
      width="1000"
      height="120"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M0 80C140 10 260 10 360 60s220 60 320 10 200-60 320-10" />
    </svg>
  );
}

/** Cinq places par ville : cinq devantures d'entreprise (toit plat, enseigne), en pointillé tant qu'elles sont libres. */
export function CinqPlaces() {
  return (
    <svg
      className="tf-places"
      viewBox="0 0 500 96"
      width="500"
      height="96"
      aria-hidden="true"
      focusable="false"
    >
      {[0, 1, 2, 3, 4].map((i) => (
        <g key={i} transform={`translate(${i * 100 + 10} 0)`}>
          <rect
            className="tf-s-place"
            x="8"
            y={i % 2 === 0 ? 14 : 26}
            width="64"
            height={i % 2 === 0 ? 76 : 64}
            rx="4"
          />
          <rect
            className="tf-s-place-porte"
            x="8"
            y={i % 2 === 0 ? 30 : 40}
            width="64"
            height="12"
          />
          <rect className="tf-s-place-vitre" x="16" y="56" width="26" height="22" rx="2" />
          <rect className="tf-s-place-porte" x="50" y="56" width="14" height="34" rx="2" />
        </g>
      ))}
    </svg>
  );
}

/** Vague entre deux bandes : remplie de la couleur de la bande du DESSUS. */
export function Vague({ classe }: { classe: string }) {
  return (
    <svg
      className={`tf-vague ${classe}`}
      viewBox="0 0 1440 56"
      width="1440"
      height="56"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M0 0h1440v30c-220-34-420-30-700 0S220 60 0 20z" />
    </svg>
  );
}
