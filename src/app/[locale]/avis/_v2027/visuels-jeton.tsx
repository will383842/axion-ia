import type { ReactNode } from "react";

/**
 * Visuels des pages à jeton v2027 (donner son avis). SVG en ligne, décoratifs, dimensions fixées (CLS 0) ; chaque
 * forme prend un jeton par sa classe (`avis-jeton.css`). Aucune image externe : rien ne part vers un autre domaine.
 */
export type PublicJeton = "client" | "collaborateur";

const ETOILE = "M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5L2.6 9.4l6.5-.9z";

const Etoiles = ({ x, y, pleines }: { x: number; y: number; pleines: number }) => (
  <>
    {[0, 1, 2, 3, 4].map((i) => (
      <path
        key={i}
        className={i < pleines ? "avj-f-brique" : "avj-f-vide"}
        transform={`translate(${x + i * 38} ${y}) scale(1.35)`}
        d={ETOILE}
      />
    ))}
  </>
);

/** Client : la feuille d'avis en cours d'écriture, le crayon, le tampon « relu » de l'équipe. */
const Client = () => (
  <svg viewBox="0 0 320 260" width="320" height="260" focusable="false">
    <circle className="avj-f-safran" cx="262" cy="52" r="34" />
    <rect className="avj-f-mocha" x="52" y="40" width="216" height="200" rx="24" />
    <rect className="avj-f-blanc" x="36" y="24" width="216" height="200" rx="24" />
    <Etoiles x={58} y={48} pleines={4} />
    <rect className="avj-f-trait" x="60" y="106" width="168" height="10" rx="5" />
    <rect className="avj-f-trait" x="60" y="128" width="140" height="10" rx="5" />
    <rect className="avj-f-trait" x="60" y="150" width="100" height="10" rx="5" />
    <path className="avj-f-brique" d="M206 206l58-58 18 18-58 58-24 6z" />
    <circle className="avj-f-vert" cx="92" cy="196" r="24" />
    <path className="avj-t-coche" d="M81 196l8 8 14-16" />
  </svg>
);

/** Collaborateur : le badge de l'équipe et son cordon, les étoiles à donner. */
const Collaborateur = () => (
  <svg viewBox="0 0 320 260" width="320" height="260" focusable="false">
    <circle className="avj-f-safran" cx="60" cy="60" r="30" />
    <path className="avj-t-cordon" d="M120 0c0 40 40 44 40 70M200 0c0 40-40 44-40 70" />
    <rect className="avj-f-mocha" x="84" y="62" width="152" height="186" rx="22" />
    <rect className="avj-f-brique" x="138" y="54" width="44" height="22" rx="8" />
    <circle className="avj-f-peau" cx="160" cy="124" r="26" />
    <path className="avj-f-brique" d="M116 196c0-26 20-40 44-40s44 14 44 40z" />
    <rect className="avj-f-blanc" x="106" y="206" width="108" height="28" rx="10" />
    {[0, 1, 2, 3, 4].map((i) => (
      <path
        key={i}
        className="avj-f-brique"
        transform={`translate(${112 + i * 20} 211) scale(0.72)`}
        d={ETOILE}
      />
    ))}
  </svg>
);

export const VISUELS_JETON: Record<PublicJeton, ReactNode> = {
  client: <Client />,
  collaborateur: <Collaborateur />,
};

/** État d'une invitation : coche (avis enregistré) ou maillon coupé (lien qui ne sert plus). */
export function VisuelEtatJeton({ merci }: { merci: boolean }) {
  return (
    <svg
      className="avj-etat-vis"
      viewBox="0 0 160 160"
      width="160"
      height="160"
      aria-hidden="true"
      focusable="false"
    >
      <circle className={merci ? "avj-f-vert-doux" : "avj-f-peche"} cx="80" cy="80" r="76" />
      {merci ? (
        <>
          <circle className="avj-f-vert" cx="80" cy="80" r="46" />
          <path className="avj-t-coche avj-t-coche--gros" d="M58 80l16 16 28-32" />
        </>
      ) : (
        <>
          <path
            className="avj-t-maillon"
            d="M70 62l-14 14a17 17 0 0 0 24 24l6-6M90 98l14-14a17 17 0 0 0-24-24l-6 6"
          />
          <path className="avj-t-coupe" d="M52 48l-8-10M40 62l-12-4M108 112l8 10M120 98l12 4" />
        </>
      )}
    </svg>
  );
}
