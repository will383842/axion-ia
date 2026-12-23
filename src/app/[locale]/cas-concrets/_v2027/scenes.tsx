/**
 * Scènes d'ENTREPRISE des cas concrets (refonte 2027) : treize lieux de travail dessinés en SVG serveur, choisis
 * d'après le champ `decor` du cas (`lib/cas-concrets/decors.ts`). Jamais de maison, de salon ni de jardin.
 * Aucune couleur écrite ici : chaque forme porte une classe `cc-s-*` dont la couleur est un jeton de la charte
 * (`public/refonte/pages/cas-concret.css`). Aucun texte dans le dessin, aucun chiffre. Aucun JavaScript.
 */
import type { ReactNode } from "react";

import type { Scene } from "@/lib/cas-concrets/decors";

/** Une personne en buste : tête ronde et épaules (D7), posée sur la ligne `y`. */
function Perso({
  x,
  y,
  habit = "cc-s-brique",
  peau = "cc-s-peau1",
  k = 1,
}: {
  x: number;
  y: number;
  habit?: string;
  peau?: string;
  k?: number;
}) {
  return (
    <g transform={`translate(${x} ${y}) scale(${k})`}>
      <path d="M-34 0q0-62 34-62q34 0 34 62z" className={habit} />
      <circle cx="0" cy="-84" r="21" className={peau} />
    </g>
  );
}

/** Un écran de tableau de bord : barres et courbe, sans aucun chiffre. */
function Ecran({ x, y, k = 1 }: { x: number; y: number; k?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${k})`}>
      <rect width="132" height="92" rx="10" className="cc-s-mocha" />
      <rect x="7" y="7" width="118" height="78" rx="6" className="cc-s-blanc" />
      <rect x="18" y="52" width="14" height="24" rx="3" className="cc-s-peche" />
      <rect x="38" y="42" width="14" height="34" rx="3" className="cc-s-safran" />
      <rect x="58" y="32" width="14" height="44" rx="3" className="cc-s-brique" />
      <path d="M18 40l22-10 20-6 26-14 24 2" className="cc-s-courbe" />
      <rect x="82" y="50" width="32" height="6" rx="3" className="cc-s-bord" />
      <rect x="82" y="62" width="22" height="6" rx="3" className="cc-s-bord" />
    </g>
  );
}

const SOL = <rect y="292" width="480" height="68" className="cc-s-sol" />;
const SOLEIL = <circle cx="408" cy="62" r="34" className="cc-s-safran" />;

const DESSINS: Readonly<Record<Scene, ReactNode>> = {
  bureau: (
    <>
      {SOLEIL}
      {SOL}
      <rect x="44" y="60" width="118" height="150" rx="10" className="cc-s-blanc" />
      <rect x="58" y="76" width="18" height="52" rx="3" className="cc-s-brique" />
      <rect x="82" y="84" width="18" height="44" rx="3" className="cc-s-vert" />
      <rect x="106" y="70" width="18" height="58" rx="3" className="cc-s-safran" />
      <rect x="58" y="146" width="90" height="10" rx="5" className="cc-s-bord" />
      <rect x="58" y="166" width="60" height="10" rx="5" className="cc-s-bord" />
      <Perso x={300} y={250} habit="cc-s-vert" />
      <Ecran x={190} y={150} />
      <rect x="246" y="242" width="20" height="14" className="cc-s-mocha" />
      <rect x="120" y="254" width="320" height="18" rx="9" className="cc-s-mocha" />
      <rect x="150" y="272" width="16" height="60" className="cc-s-mocha" />
      <rect x="394" y="272" width="16" height="60" className="cc-s-mocha" />
      <rect x="352" y="226" width="56" height="28" rx="6" className="cc-s-blanc" />
    </>
  ),
  reunion: (
    <>
      {SOL}
      <rect x="150" y="40" width="180" height="112" rx="12" className="cc-s-mocha" />
      <rect x="160" y="50" width="160" height="92" rx="7" className="cc-s-blanc" />
      <path d="M176 122l30-18 26 6 34-34 38 4" className="cc-s-courbe" />
      <rect x="176" y="62" width="52" height="8" rx="4" className="cc-s-bord" />
      <Perso x={104} y={262} habit="cc-s-brique" />
      <Perso x={240} y={254} habit="cc-s-safran" peau="cc-s-peau2" k={0.92} />
      <Perso x={376} y={262} habit="cc-s-vert" />
      <rect x="40" y="258" width="400" height="26" rx="13" className="cc-s-mocha" />
      <rect x="136" y="242" width="52" height="16" rx="4" className="cc-s-blanc" />
      <rect x="300" y="242" width="52" height="16" rx="4" className="cc-s-blanc" />
    </>
  ),
  atelier: (
    <>
      {SOL}
      <rect x="36" y="48" width="170" height="96" rx="10" className="cc-s-blanc" />
      <circle cx="70" cy="82" r="16" className="cc-s-brique" />
      <rect x="100" y="68" width="12" height="56" rx="6" className="cc-s-mocha" />
      <rect x="126" y="68" width="12" height="40" rx="6" className="cc-s-safran" />
      <rect x="152" y="68" width="34" height="12" rx="6" className="cc-s-vert" />
      <rect x="262" y="120" width="170" height="172" rx="14" className="cc-s-mocha" />
      <rect x="280" y="138" width="74" height="54" rx="8" className="cc-s-blanc" />
      <circle cx="392" cy="166" r="24" className="cc-s-safran" />
      <circle cx="392" cy="166" r="9" className="cc-s-mocha" />
      <rect x="280" y="212" width="134" height="14" rx="7" className="cc-s-brique" />
      <rect x="280" y="238" width="90" height="14" rx="7" className="cc-s-peche" />
      <Perso x={172} y={262} habit="cc-s-vert" peau="cc-s-peau2" />
      <rect x="60" y="258" width="190" height="16" rx="8" className="cc-s-brique" />
      <rect x="78" y="274" width="14" height="50" className="cc-s-mocha" />
      <rect x="218" y="274" width="14" height="50" className="cc-s-mocha" />
    </>
  ),
  entrepot: (
    <>
      {SOL}
      <rect x="40" y="52" width="10" height="240" className="cc-s-mocha" />
      <rect x="236" y="52" width="10" height="240" className="cc-s-mocha" />
      <rect x="40" y="120" width="206" height="10" className="cc-s-mocha" />
      <rect x="40" y="206" width="206" height="10" className="cc-s-mocha" />
      <rect x="62" y="68" width="56" height="52" rx="6" className="cc-s-peche" />
      <rect x="128" y="80" width="46" height="40" rx="6" className="cc-s-brique" />
      <rect x="184" y="72" width="42" height="48" rx="6" className="cc-s-safran" />
      <rect x="62" y="146" width="70" height="60" rx="6" className="cc-s-brique" />
      <rect x="142" y="158" width="84" height="48" rx="6" className="cc-s-peche" />
      <rect x="62" y="232" width="48" height="60" rx="6" className="cc-s-safran" />
      <rect x="120" y="244" width="106" height="48" rx="6" className="cc-s-vert" />
      <Perso x={346} y={292} habit="cc-s-brique" />
      <rect x="372" y="222" width="44" height="58" rx="7" className="cc-s-mocha" />
      <rect x="378" y="228" width="32" height="40" rx="4" className="cc-s-blanc" />
      <rect x="280" y="300" width="150" height="12" rx="4" className="cc-s-mocha" />
    </>
  ),
  chantier: (
    <>
      {SOLEIL}
      {SOL}
      <rect x="60" y="84" width="200" height="208" className="cc-s-blanc" />
      <rect x="84" y="108" width="40" height="46" className="cc-s-peche" />
      <rect x="140" y="108" width="40" height="46" className="cc-s-peche" />
      <rect x="196" y="108" width="40" height="46" className="cc-s-peche" />
      <rect x="84" y="176" width="40" height="46" className="cc-s-peche" />
      <rect x="140" y="176" width="40" height="46" className="cc-s-brique" />
      <rect x="196" y="176" width="40" height="46" className="cc-s-peche" />
      <path d="M44 292V60M276 292V60M44 130h232M44 210h232M44 60h232" className="cc-s-tube" />
      <Perso x={366} y={292} habit="cc-s-vert" peau="cc-s-peau2" />
      <path d="M342 196a24 24 0 0 1 48 0z" className="cc-s-safran" />
      <rect x="336" y="194" width="60" height="8" rx="4" className="cc-s-safran" />
      <path d="M296 292l16-46 16 46z" className="cc-s-brique" />
      <rect x="290" y="290" width="44" height="8" rx="4" className="cc-s-mocha" />
    </>
  ),
  commerce: (
    <>
      {SOL}
      <rect x="30" y="34" width="420" height="34" rx="8" className="cc-s-brique" />
      <path d="M30 68h420l-18 30H48z" className="cc-s-safran" />
      <rect x="52" y="116" width="150" height="10" className="cc-s-mocha" />
      <rect x="52" y="176" width="150" height="10" className="cc-s-mocha" />
      <rect x="62" y="84" width="22" height="32" rx="5" className="cc-s-vert" />
      <rect x="92" y="92" width="22" height="24" rx="5" className="cc-s-peche" />
      <circle cx="140" cy="102" r="14" className="cc-s-brique" />
      <rect x="166" y="88" width="24" height="28" rx="5" className="cc-s-blanc" />
      <rect x="62" y="142" width="30" height="34" rx="5" className="cc-s-blanc" />
      <circle cx="118" cy="160" r="16" className="cc-s-safran" />
      <rect x="146" y="146" width="44" height="30" rx="5" className="cc-s-brique" />
      <Perso x={330} y={250} habit="cc-s-vert" />
      <rect x="230" y="246" width="220" height="86" rx="10" className="cc-s-mocha" />
      <rect x="386" y="206" width="48" height="40" rx="6" className="cc-s-blanc" />
      <rect x="394" y="214" width="32" height="12" rx="3" className="cc-s-peche" />
      <rect x="250" y="268" width="90" height="10" rx="5" className="cc-s-corail" />
    </>
  ),
  accueil: (
    <>
      {SOL}
      <rect x="64" y="48" width="150" height="58" rx="12" className="cc-s-blanc" />
      <rect x="82" y="66" width="70" height="10" rx="5" className="cc-s-brique" />
      <rect x="82" y="84" width="104" height="8" rx="4" className="cc-s-bord" />
      <circle cx="388" cy="84" r="34" className="cc-s-blanc" />
      <path d="M388 62v22l14 10" className="cc-s-aiguille" />
      <Perso x={236} y={250} habit="cc-s-brique" peau="cc-s-peau2" />
      <path d="M212 164a24 24 0 0 1 48 0" className="cc-s-casque" />
      <rect x="206" y="160" width="10" height="20" rx="5" className="cc-s-mocha" />
      <path d="M60 246h360a20 20 0 0 1 20 20v66H40v-66a20 20 0 0 1 20-20z" className="cc-s-mocha" />
      <rect x="300" y="200" width="78" height="46" rx="6" className="cc-s-blanc" />
      <rect x="310" y="210" width="40" height="8" rx="4" className="cc-s-safran" />
      <rect x="310" y="224" width="56" height="8" rx="4" className="cc-s-bord" />
      <rect x="80" y="270" width="140" height="12" rx="6" className="cc-s-corail" />
    </>
  ),
  cuisine: (
    <>
      {SOL}
      <path d="M150 34h180l34 58H116z" className="cc-s-mocha" />
      <rect x="226" y="20" width="28" height="20" className="cc-s-mocha" />
      <rect x="44" y="112" width="12" height="60" rx="4" className="cc-s-blanc" />
      <rect x="64" y="112" width="12" height="44" rx="4" className="cc-s-safran" />
      <rect x="84" y="112" width="12" height="52" rx="4" className="cc-s-blanc" />
      <rect x="36" y="104" width="68" height="8" rx="4" className="cc-s-mocha" />
      <Perso x={240} y={254} habit="cc-s-blanc" />
      <path d="M216 152q-14-30 10-36q4-22 28-10q22-6 20 18q14 12-4 28z" className="cc-s-blanc" />
      <rect x="40" y="250" width="400" height="20" rx="6" className="cc-s-mocha" />
      <rect x="40" y="270" width="400" height="62" className="cc-s-brique" />
      <rect x="90" y="214" width="74" height="36" rx="8" className="cc-s-corail" />
      <rect x="76" y="222" width="102" height="8" rx="4" className="cc-s-mocha" />
      <rect x="330" y="206" width="60" height="44" rx="8" className="cc-s-safran" />
      <rect x="318" y="216" width="84" height="8" rx="4" className="cc-s-mocha" />
      <rect x="64" y="288" width="60" height="28" rx="6" className="cc-s-peche" />
      <rect x="356" y="288" width="60" height="28" rx="6" className="cc-s-peche" />
    </>
  ),
  sante: (
    <>
      {SOL}
      <rect x="44" y="48" width="130" height="150" rx="12" className="cc-s-blanc" />
      <rect x="60" y="66" width="98" height="10" rx="5" className="cc-s-vert" />
      <rect x="60" y="88" width="26" height="22" rx="4" className="cc-s-vert-doux" />
      <rect x="96" y="88" width="26" height="22" rx="4" className="cc-s-safran" />
      <rect x="132" y="88" width="26" height="22" rx="4" className="cc-s-vert-doux" />
      <rect x="60" y="120" width="26" height="22" rx="4" className="cc-s-vert-doux" />
      <rect x="96" y="120" width="26" height="22" rx="4" className="cc-s-vert-doux" />
      <rect x="132" y="120" width="26" height="22" rx="4" className="cc-s-brique" />
      <rect x="60" y="152" width="26" height="22" rx="4" className="cc-s-safran" />
      <rect x="96" y="152" width="26" height="22" rx="4" className="cc-s-vert-doux" />
      <circle cx="392" cy="86" r="36" className="cc-s-vert" />
      <path d="M382 64h20v12h12v20h-12v12h-20V96h-12V76h12z" className="cc-s-blanc" />
      <Perso x={268} y={250} habit="cc-s-blanc" />
      <path d="M40 246h400v86H40z" className="cc-s-vert" />
      <rect x="40" y="246" width="400" height="14" className="cc-s-mocha" />
      <rect x="318" y="204" width="70" height="42" rx="6" className="cc-s-mocha" />
      <rect x="324" y="210" width="58" height="30" rx="3" className="cc-s-blanc" />
    </>
  ),
  vehicule: (
    <>
      {SOLEIL}
      {SOL}
      <rect x="30" y="96" width="150" height="196" className="cc-s-blanc" />
      <rect x="48" y="118" width="34" height="34" className="cc-s-peche" />
      <rect x="96" y="118" width="34" height="34" className="cc-s-peche" />
      <rect x="48" y="170" width="34" height="34" className="cc-s-peche" />
      <rect x="96" y="170" width="34" height="34" className="cc-s-peche" />
      <rect x="30" y="84" width="150" height="18" className="cc-s-brique" />
      <path
        d="M190 170h176a12 12 0 0 1 12 12v102H178V182a12 12 0 0 1 12-12z"
        className="cc-s-brique"
      />
      <path d="M378 202h44l30 44v38h-74z" className="cc-s-mocha" />
      <path d="M390 214h26l20 30h-46z" className="cc-s-blanc" />
      <rect x="206" y="196" width="118" height="48" rx="8" className="cc-s-blanc" />
      <rect x="220" y="210" width="60" height="8" rx="4" className="cc-s-safran" />
      <rect x="220" y="224" width="86" height="8" rx="4" className="cc-s-bord" />
      <circle cx="232" cy="290" r="26" className="cc-s-ink" />
      <circle cx="232" cy="290" r="10" className="cc-s-blanc" />
      <circle cx="404" cy="290" r="26" className="cc-s-ink" />
      <circle cx="404" cy="290" r="10" className="cc-s-blanc" />
      <rect x="40" y="330" width="60" height="8" rx="4" className="cc-s-blanc" />
      <rect x="130" y="330" width="60" height="8" rx="4" className="cc-s-blanc" />
      <rect x="290" y="330" width="60" height="8" rx="4" className="cc-s-blanc" />
    </>
  ),
  ferme: (
    <>
      {SOLEIL}
      <rect y="268" width="480" height="92" className="cc-s-vert" />
      <path d="M0 300h480M0 326h480" className="cc-s-sillon" />
      <path d="M40 268V150q110-76 220 0v118z" className="cc-s-brique" />
      <rect x="110" y="170" width="80" height="98" className="cc-s-mocha" />
      <path d="M110 170l80 98M190 170l-80 98" className="cc-s-croisillon" />
      <rect x="290" y="232" width="62" height="36" rx="5" className="cc-s-safran" />
      <rect x="298" y="216" width="46" height="18" rx="9" className="cc-s-vert-doux" />
      <rect x="360" y="240" width="56" height="28" rx="5" className="cc-s-peche" />
      <rect x="366" y="226" width="44" height="16" rx="8" className="cc-s-corail" />
      <Perso x={420} y={330} habit="cc-s-mocha" peau="cc-s-peau2" k={0.9} />
    </>
  ),
  collectif: (
    <>
      {SOL}
      <path d="M90 108l150-72 150 72z" className="cc-s-brique" />
      <circle cx="240" cy="78" r="16" className="cc-s-safran" />
      <rect x="90" y="108" width="300" height="22" className="cc-s-mocha" />
      <rect x="100" y="130" width="280" height="162" className="cc-s-blanc" />
      <rect x="118" y="130" width="22" height="162" className="cc-s-peche" />
      <rect x="176" y="130" width="22" height="162" className="cc-s-peche" />
      <rect x="282" y="130" width="22" height="162" className="cc-s-peche" />
      <rect x="340" y="130" width="22" height="162" className="cc-s-peche" />
      <path d="M212 292v-84a28 28 0 0 1 56 0v84z" className="cc-s-mocha" />
      <rect x="76" y="286" width="328" height="12" className="cc-s-mocha" />
      <Perso x={58} y={330} habit="cc-s-vert" k={0.86} />
      <Perso x={420} y={330} habit="cc-s-brique" peau="cc-s-peau2" k={0.86} />
    </>
  ),
  formation: (
    <>
      {SOL}
      <rect x="130" y="36" width="250" height="150" rx="12" className="cc-s-mocha" />
      <rect x="140" y="46" width="230" height="130" rx="7" className="cc-s-blanc" />
      <rect x="160" y="130" width="24" height="30" rx="4" className="cc-s-peche" />
      <rect x="194" y="112" width="24" height="48" rx="4" className="cc-s-safran" />
      <rect x="228" y="92" width="24" height="68" rx="4" className="cc-s-brique" />
      <rect x="276" y="70" width="74" height="10" rx="5" className="cc-s-bord" />
      <rect x="276" y="90" width="54" height="10" rx="5" className="cc-s-bord" />
      <rect x="276" y="110" width="66" height="10" rx="5" className="cc-s-bord" />
      <Perso x={72} y={262} habit="cc-s-brique" peau="cc-s-peau2" />
      <path d="M100 196l44-40" className="cc-s-baguette" />
      <Perso x={196} y={350} habit="cc-s-vert" k={0.9} />
      <Perso x={300} y={350} habit="cc-s-mocha" peau="cc-s-peau2" k={0.9} />
      <Perso x={404} y={350} habit="cc-s-safran" k={0.9} />
    </>
  ),
};

/**
 * Une scène. `alt` renseigné : image informative (`role="img"`). Sans `alt` : décor (`aria-hidden`), pour les
 * cartes de liste dont le titre dit déjà le sujet.
 */
export function SceneDecor({
  scene,
  alt,
  classe = "",
}: {
  scene: Scene;
  alt?: string | undefined;
  classe?: string | undefined;
}) {
  const acces = alt
    ? ({ role: "img", "aria-label": alt } as const)
    : ({ "aria-hidden": true, focusable: false } as const);
  return (
    <svg
      className={`cc-scene cc-scene--${scene}${classe ? ` ${classe}` : ""}`}
      viewBox="0 0 480 360"
      preserveAspectRatio="xMidYMid slice"
      width="480"
      height="360"
      xmlns="http://www.w3.org/2000/svg"
      {...acces}
    >
      <rect width="480" height="360" className="cc-s-fond" />
      {DESSINS[scene]}
    </svg>
  );
}
