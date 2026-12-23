import type { ReactNode } from "react";

/**
 * Visuels de tête du hub, du hub vide, de la charte et de « déposer un avis » v2027. SVG en ligne, décoratifs,
 * dimensions fixées (CLS 0) ; chaque forme prend un jeton par sa classe (`avis.css`). Les étoiles sont toujours
 * VIDES : un dessin ne doit jamais passer pour une note reçue.
 */
export type VisuelTete = "hub" | "vide" | "charte" | "deposer";

const ETOILE = "M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5L2.6 9.4l6.5-.9z";

const Cadre = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 480 300" width="480" height="300" aria-hidden="true" focusable="false">
    {children}
  </svg>
);

const EtoilesVides = ({ x, y, pas = 36 }: { x: number; y: number; pas?: number }) => (
  <>
    {[0, 1, 2, 3, 4].map((i) => (
      <path
        key={i}
        className="avt-etoile"
        transform={`translate(${x + i * pas} ${y}) scale(1.25)`}
        d={ETOILE}
      />
    ))}
  </>
);

const Lignes = ({ x, y, l }: { x: number; y: number; l: ReadonlyArray<number> }) => (
  <>
    {l.map((w, i) => (
      <rect key={i} className="avt-trait" x={x} y={y + i * 22} width={w} height="10" rx="5" />
    ))}
  </>
);

/** Hub : deux bulles, celle du client et la réponse de l'équipe. */
const Hub = () => (
  <Cadre>
    <circle className="avt-safran" cx="404" cy="66" r="36" />
    <path
      className="avt-blanc"
      d="M60 28h260a26 26 0 0 1 26 26v96a26 26 0 0 1-26 26H112l-46 34v-34h-6a26 26 0 0 1-26-26V54a26 26 0 0 1 26-26z"
    />
    <EtoilesVides x={62} y={50} />
    <Lignes x={64} y={98} l={[238, 200, 120]} />
    <path
      className="avt-mocha"
      d="M208 196h208a24 24 0 0 1 24 24v38a24 24 0 0 1-24 24H208a24 24 0 0 1-24-24v-38a24 24 0 0 1 24-24z"
    />
    <circle className="avt-brique" cx="222" cy="239" r="19" />
    <path className="avt-coche" d="M213 239l7 7 12-14" />
    <rect className="avt-ligne-sombre" x="256" y="222" width="150" height="10" rx="5" />
    <rect className="avt-ligne-sombre" x="256" y="244" width="96" height="10" rx="5" />
  </Cadre>
);

/** Hub vide : une enveloppe ouverte, la feuille d'avis encore blanche. */
const Vide = () => (
  <Cadre>
    <circle className="avt-safran" cx="86" cy="72" r="34" />
    <path className="avt-mocha" d="M92 136l148-96 148 96v138H92z" />
    <rect className="avt-blanc" x="126" y="34" width="228" height="190" rx="18" />
    <EtoilesVides x={148} y={58} pas={38} />
    <Lignes x={150} y={108} l={[180, 140]} />
    <path
      className="avt-brique"
      d="M80 140l160 86 160-86v124a20 20 0 0 1-20 20H100a20 20 0 0 1-20-20z"
    />
    <path className="avt-pli" d="M88 278l108-74M392 278l-108-74" />
  </Cadre>
);

/** Charte : la règle écrite, ses points cochés, la loupe de la relecture. */
const Charte = () => (
  <Cadre>
    <circle className="avt-safran" cx="98" cy="70" r="34" />
    <rect className="avt-mocha" x="142" y="32" width="216" height="250" rx="22" />
    <rect className="avt-blanc" x="126" y="18" width="216" height="250" rx="22" />
    {[0, 1, 2, 3].map((i) => (
      <g key={i}>
        <circle className="avt-vert" cx="162" cy={62 + i * 54} r="15" />
        <path className="avt-coche" d={`M155 ${62 + i * 54}l5 6 10-12`} />
        <Lignes x={194} y={56 + i * 54} l={[i % 2 ? 84 : 116]} />
      </g>
    ))}
    <path className="avt-manche" d="M388 226l38 40" />
    <circle className="avt-loupe" cx="350" cy="186" r="50" />
  </Cadre>
);

/** Déposer : la feuille d'avis à remplir et le crayon. */
const Deposer = () => (
  <Cadre>
    <circle className="avt-safran" cx="394" cy="66" r="36" />
    <rect className="avt-mocha" x="104" y="36" width="260" height="246" rx="24" />
    <rect className="avt-blanc" x="86" y="20" width="260" height="246" rx="24" />
    <EtoilesVides x={114} y={48} pas={40} />
    <Lignes x={118} y={106} l={[196, 164]} />
    <rect className="avt-champ" x="118" y="164" width="196" height="72" rx="14" />
    <path className="avt-brique" d="M298 214l92-92 26 26-92 92-34 8z" />
  </Cadre>
);

export const VISUELS_TETE: Record<VisuelTete, ReactNode> = {
  hub: <Hub />,
  vide: <Vide />,
  charte: <Charte />,
  deposer: <Deposer />,
};
