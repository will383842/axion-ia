/**
 * Les grandes scènes du haut de page : deux personnes qui se parlent, dans un lieu professionnel dessiné.
 * Chaque page a la sienne (`scenes-humaines.ts`). Ni photo, ni nom, aucune personne réelle ; aucune couleur en dur.
 */
import type { ReactNode } from "react";
import {
  libelleDeScene,
  sceneDe,
  type Decor,
  type NomPersonne,
  type Pose,
} from "./scenes-humaines";

const C = {
  ivoire: "var(--color-pep-creme-abricot)",
  papier: "var(--color-paper)",
  sable: "var(--color-sand-deep)",
  mocha: "var(--color-mocha)",
  mochaDoux: "var(--color-mocha-soft)",
  brique: "var(--color-terracotta)",
  brun: "var(--color-terracotta-deep)",
  corail: "var(--color-terracotta-on-mocha)",
  peche: "var(--color-pep-peche)",
  rose: "var(--color-terracotta-soft)",
  safran: "var(--color-pep-safran)",
  or: "var(--color-pep-or)",
  vert: "var(--color-pep-vert)",
  vertDoux: "var(--color-pep-vert-soft)",
  gris: "color-mix(in srgb, var(--color-mocha) 25%, var(--color-paper))",
} as const;

const PEAU = {
  claire: "color-mix(in srgb, var(--color-terracotta-on-mocha) 25%, var(--color-pep-peche))",
  mate: "color-mix(in srgb, var(--color-terracotta-on-mocha) 60%, var(--color-pep-peche))",
  foncee: "color-mix(in srgb, var(--color-mocha) 55%, var(--color-terracotta-on-mocha))",
} as const;

type Coupe = "court" | "carre" | "chignon" | "couronne" | "boucles";

interface Allure {
  peau: keyof typeof PEAU;
  coupe: Coupe;
  cheveux: string;
  haut: string;
  bas: string;
  lunettes?: boolean;
  tablier?: boolean;
  robe?: boolean;
}

const ALLURES: Record<NomPersonne, Allure> = {
  ancien: {
    peau: "claire",
    coupe: "court",
    cheveux: C.gris,
    haut: C.safran,
    bas: C.mocha,
    lunettes: true,
  },
  ancienne: {
    peau: "mate",
    coupe: "chignon",
    cheveux: C.gris,
    haut: C.brique,
    bas: C.mocha,
    robe: true,
  },
  sage: {
    peau: "foncee",
    coupe: "couronne",
    cheveux: C.gris,
    haut: C.vert,
    bas: C.mocha,
    lunettes: true,
  },
  dirigeante: {
    peau: "foncee",
    coupe: "chignon",
    cheveux: C.mocha,
    haut: C.brique,
    bas: C.mochaDoux,
  },
  dirigeant: { peau: "claire", coupe: "court", cheveux: C.brun, haut: C.vert, bas: C.mocha },
  jeune: { peau: "mate", coupe: "boucles", cheveux: C.mocha, haut: C.safran, bas: C.mochaDoux },
  etudiante: { peau: "claire", coupe: "carre", cheveux: C.brun, haut: C.corail, bas: C.mocha },
  collegue: { peau: "foncee", coupe: "court", cheveux: C.mocha, haut: C.safran, bas: C.mocha },
  conseillere: {
    peau: "claire",
    coupe: "carre",
    cheveux: C.mocha,
    haut: C.vert,
    bas: C.mocha,
    robe: true,
  },
  voisin: {
    peau: "mate",
    coupe: "couronne",
    cheveux: C.mocha,
    haut: C.brun,
    bas: C.mocha,
    lunettes: true,
  },
  artisane: {
    peau: "mate",
    coupe: "chignon",
    cheveux: C.brun,
    haut: C.brique,
    bas: C.mocha,
    tablier: true,
  },
  commercant: {
    peau: "claire",
    coupe: "couronne",
    cheveux: C.brun,
    haut: C.brun,
    bas: C.mocha,
    tablier: true,
  },
};

function Cheveux({ coupe, c }: { coupe: Coupe; c: string }) {
  if (coupe === "couronne")
    return <path d="M-18-146c-3-8-2-14 2-18l4 8-1 12zM18-146c3-8 2-14-2-18l-4 8 1 12z" fill={c} />;
  if (coupe === "carre")
    return (
      <path
        d="M-20-134c-4-22 0-40 20-40s24 18 20 40h-8c2-10 1-17-3-22-8 3-16 2-20 0-3 6-3 13-1 22z"
        fill={c}
      />
    );
  if (coupe === "boucles")
    return (
      <g fill={c}>
        <circle cx="-14" cy="-160" r="9" />
        <circle cx="-3" cy="-168" r="10" />
        <circle cx="10" cy="-165" r="9" />
        <circle cx="17" cy="-155" r="7" />
      </g>
    );
  return (
    <>
      {coupe === "chignon" ? <circle cx="0" cy="-177" r="8" fill={c} /> : null}
      <path d="M-18-152c-1-14 7-22 18-22s19 8 18 22c-4-7-8-9-18-9s-14 2-18 9z" fill={c} />
    </>
  );
}

function Membre({ d, c, w = 11 }: { d: string; c: string; w?: number }) {
  return (
    <path
      d={d}
      fill="none"
      stroke={c}
      strokeWidth={w}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  );
}

interface Bras {
  arriere: readonly [string, number, number];
  avant: readonly [string, number, number];
}

const BRAS = {
  raconte: {
    arriere: ["M-14-118L-8-92L18-84", 18, -84],
    avant: ["M14-118L34-104L52-120", 52, -120],
  },
  ecoute: { arriere: ["M-14-118L-8-92L18-86", 18, -86], avant: ["M14-118L24-96L44-92", 44, -92] },
  serre: {
    arriere: ["M-14-118L-22-94L-17-72", -17, -72],
    avant: ["M14-118L34-103L54-101", 54, -101],
  },
  tend: {
    arriere: ["M-14-118L-22-94L-17-72", -17, -72],
    avant: ["M14-118L28-98L48-108", 48, -108],
  },
  accueille: {
    arriere: ["M-14-118L-24-96L-10-82", -10, -82],
    avant: ["M14-118L30-100L44-88", 44, -88],
  },
} satisfies Record<string, Bras>;

function Humain({
  nom,
  x,
  sens = 1,
  assis = false,
  bras,
  haut,
}: {
  nom: NomPersonne;
  /** Couleur du vêtement, choisie par `tenues` pour ressortir sur le décor. */
  haut: string;
  x: number;
  sens?: 1 | -1;
  assis?: boolean;
  bras: keyof typeof BRAS;
}) {
  const a = { ...ALLURES[nom], haut };
  const b = BRAS[bras];
  const peau = PEAU[a.peau];
  return (
    <g transform={`translate(${x} 524) scale(${1.28 * sens} 1.28)`}>
      {assis ? (
        <>
          <Membre d="M-4-50L32-50L32-5" c={a.bas} w={14} />
          <Membre d="M4-50L38-48L40-5" c={a.bas} w={14} />
          <path d="M26-7h20c5 0 7 7 7 7H26zM34-7h20c5 0 7 7 7 7H34z" fill={C.mocha} />
        </>
      ) : (
        <>
          <Membre d="M-8-72L-9-6" c={a.bas} w={14} />
          <Membre d="M8-72L9-6" c={a.bas} w={14} />
          <path d="M-17-6h15v6h-20c0-4 2-6 5-6zM2-6h15c3 0 5 2 5 6H2z" fill={C.mocha} />
        </>
      )}
      <g transform={assis ? "translate(0 22)" : undefined}>
        <Membre d={b.arriere[0]} c={a.haut} />
        <circle cx={b.arriere[1]} cy={b.arriere[2]} r="6.5" fill={peau} />
        <path d="M-6-136h12v14H-6z" fill={peau} />
        <path d={`M-20-112c0-10 8-15 20-15s20 5 20 15l-2 ${a.robe ? 52 : 44}h-36z`} fill={a.haut} />
        {a.tablier ? <path d="M-11-114h22l4 46h-30z" fill={C.papier} /> : null}
        <path d="M-6-127l6 9 6-9z" fill={peau} />
        <circle cx="0" cy="-149" r="17" fill={peau} />
        <Cheveux coupe={a.coupe} c={a.cheveux} />
        <g fill={C.mocha}>
          <circle cx="6" cy="-148" r="1.8" />
          <circle cx="-5" cy="-148" r="1.8" />
        </g>
        <path
          d="M-4-141q5 5 9 0"
          fill="none"
          stroke={C.mocha}
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        {a.lunettes ? (
          <g fill="none" stroke={C.mocha} strokeWidth="1.6">
            <circle cx="-6" cy="-148" r="5.2" />
            <circle cx="7" cy="-148" r="5.2" />
          </g>
        ) : null}
        <Membre d={b.avant[0]} c={a.haut} />
        <circle cx={b.avant[1]} cy={b.avant[2]} r="6.5" fill={peau} />
      </g>
    </g>
  );
}

function Vitres({
  x,
  y,
  n,
  m,
  w = 20,
  h = 26,
  dx = 12,
  dy = 16,
  tons,
}: {
  x: number;
  y: number;
  n: number;
  m: number;
  w?: number;
  h?: number;
  dx?: number;
  dy?: number;
  tons: readonly string[];
}) {
  return (
    <>
      {Array.from({ length: n * m }, (_, k) => {
        const i = k % n;
        const j = Math.floor(k / n);
        return (
          <rect
            key={k}
            x={x + i * (w + dx)}
            y={y + j * (h + dy)}
            width={w}
            height={h}
            rx="3"
            fill={tons[(i * 3 + j * 2) % tons.length]}
          />
        );
      })}
    </>
  );
}

function Plante({ x, y = 524, k = 1 }: { x: number; y?: number; k?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${k})`}>
      <path
        d="M0-26C-26-34-24-62-20-70-4-60 0-44 0-26zM0-26C24-32 26-54 22-64 6-56 0-44 0-26zM0-24C-4-52 2-74 6-84 16-66 10-40 0-24z"
        fill={C.vert}
      />
      <path d="M-17-28h34l-5 28h-24z" fill={C.brique} />
    </g>
  );
}

function Lampe({ x, l = 90 }: { x: number; l?: number }) {
  return (
    <>
      <path d={`M${x} 130v${l}`} stroke={C.mocha} strokeWidth="4" />
      <path d={`M${x - 24} ${152 + l}c0-14 10-22 24-22s24 8 24 22z`} fill={C.mocha} />
      <path d={`M${x - 22} ${152 + l}h44l30 90h-104z`} fill={C.safran} opacity=".25" />
    </>
  );
}

function Tasse({ x }: { x: number }) {
  return (
    <g transform={`translate(${x} 426)`}>
      <path d="M-9-14h18v7c0 5-4 7-9 7s-9-2-9-7z" fill={C.papier} />
      <path d="M9-12c7 0 7 8 0 8" fill="none" stroke={C.papier} strokeWidth="3" />
      <path
        d="M-3-20c-3-4 3-6 0-10M4-20c-3-4 3-6 0-10"
        fill="none"
        stroke={C.papier}
        strokeWidth="2"
        strokeLinecap="round"
      />
    </g>
  );
}

function Rayons({
  x,
  y,
  w,
  rangs,
  tons,
}: {
  x: number;
  y: number;
  w: number;
  rangs: number;
  tons: readonly string[];
}) {
  const n = Math.floor((w - 10) / 24);
  return (
    <>
      {Array.from({ length: rangs }, (_, r) => (
        <g key={r}>
          <rect x={x} y={y + r * 62 + 46} width={w} height="8" rx="3" fill={C.brun} />
          {Array.from({ length: n }, (_, i) => {
            const h = 24 + ((i * 7 + r * 5) % 4) * 6;
            return (
              <rect
                key={i}
                x={x + 8 + i * 24}
                y={y + r * 62 + 46 - h}
                width="17"
                height={h}
                rx="4"
                fill={tons[(i + r * 2) % tons.length]}
              />
            );
          })}
        </g>
      ))}
    </>
  );
}

const SOLEIL = <circle cx="560" cy="205" r="52" fill={C.safran} />;

/** Seize lieux de travail. Ce qui les fait reconnaître reste entre x = 140 et 620 : le téléphone recadre là. */
const DECORS: Record<Decor, { fond: string; sol: string; dessin: ReactNode }> = {
  cafe: {
    fond: C.peche,
    sol: C.mocha,
    dessin: (
      <>
        <circle cx="660" cy="130" r="60" fill={C.safran} />
        <rect x="20" y="220" width="110" height="300" fill={C.corail} />
        <Vitres x={36} y={246} n={2} m={5} w={28} dx={18} tons={[C.peche, C.ivoire]} />
        <rect x="150" y="180" width="460" height="340" fill={C.brun} />
        <rect x="176" y="262" width="250" height="200" rx="10" fill={C.ivoire} />
        <rect x="456" y="262" width="124" height="258" rx="10" fill={C.mocha} />
        <rect x="474" y="282" width="88" height="130" rx="8" fill={C.safran} />
        <path d="M140 196h480l22 54H118z" fill={C.ivoire} />
        <path
          d="M188 196h48l-6 54h-54zM284 196h48v54h-52zM380 196h48l4 54h-52zM476 196h48l12 54h-52z"
          fill={C.brique}
        />
        <Lampe x={240} l={150} />
        <Plante x={150} k={1.2} />
        <Plante x={612} />
      </>
    ),
  },
  bureau: {
    fond: C.ivoire,
    sol: C.brun,
    dessin: (
      <>
        <rect x="150" y="150" width="280" height="200" rx="14" fill={C.peche} />
        <circle cx="360" cy="215" r="32" fill={C.safran} />
        <path d="M150 350v-60h50v-50h48v70h44v-40h56v80z" fill={C.corail} />
        <path d="M290 150v200M150 250h280" stroke={C.papier} strokeWidth="8" />
        <Rayons x={460} y={170} w={170} rangs={4} tons={[C.brique, C.safran, C.vert, C.peche]} />
        <Lampe x={110} />
        <rect x="36" y="420" width="120" height="100" rx="8" fill={C.brique} />
        <path d="M46 452h100M46 486h100" stroke={C.peche} strokeWidth="4" />
        <Plante x={96} y={420} k={0.9} />
        <Plante x={690} k={1.5} />
      </>
    ),
  },
  atelier: {
    fond: C.peche,
    sol: C.mocha,
    dessin: (
      <>
        <path d="M40 520V230l110-70v70l110-70v70l110-70v70l110-70v70l110-70v360z" fill={C.corail} />
        <Vitres
          x={80}
          y={262}
          n={6}
          m={2}
          w={56}
          h={44}
          dx={24}
          dy={22}
          tons={[C.ivoire, C.safran, C.peche]}
        />
        <rect x="560" y="300" width="150" height="220" rx="10" fill={C.brun} />
        <circle cx="635" cy="372" r="42" fill={C.safran} />
        <circle cx="635" cy="372" r="16" fill={C.brun} />
        <path d="M584 446h102v18H584zM584 476h70v18h-70z" fill={C.peche} />
        <g stroke={C.mocha} strokeWidth="10" strokeLinecap="round">
          <path d="M160 410v90M190 400v100M220 415v85" />
        </g>
        <path d="M140 400h100" stroke={C.brique} strokeWidth="12" strokeLinecap="round" />
        <path d="M60 470h90v50H60z" fill={C.vert} />
      </>
    ),
  },
  quai: {
    fond: C.vertDoux,
    sol: C.mocha,
    dessin: (
      <>
        {SOLEIL}
        <rect x="20" y="210" width="380" height="310" fill={C.brique} />
        <path d="M20 210h380v26H20z" fill={C.brun} />
        <rect x="60" y="280" width="130" height="240" fill={C.ivoire} />
        <path d="M60 312h130M60 344h130M60 376h130" stroke={C.peche} strokeWidth="5" />
        <rect x="224" y="280" width="140" height="240" fill={C.mocha} />
        <g>
          <path d="M430 290h200v196H430z" fill={C.safran} />
          <path d="M630 350h62l44 60v76H630z" fill={C.papier} />
          <path d="M652 368h34l28 42h-62z" fill={C.peche} />
          <circle cx="480" cy="494" r="28" fill={C.mocha} />
          <circle cx="680" cy="494" r="28" fill={C.mocha} />
          <circle cx="480" cy="494" r="11" fill={C.ivoire} />
          <circle cx="680" cy="494" r="11" fill={C.ivoire} />
        </g>
        <path d="M80 468h52v52H80zM136 468h52v52h-52zM106 414h52v52h-52z" fill={C.corail} />
      </>
    ),
  },
  vignes: {
    fond: C.peche,
    sol: C.brun,
    dessin: (
      <>
        {SOLEIL}
        <path d="M0 380q190-110 380-30t380-40v210H0z" fill={C.vert} />
        <path d="M0 440q190-90 380-26t380-34v140H0z" fill={C.vertDoux} />
        <g stroke={C.vert} strokeWidth="14" strokeLinecap="round" strokeDasharray="2 30">
          <path d="M20 462q180-70 360-20t360-24M10 494q190-60 370-14t370-20" fill="none" />
        </g>
        <path d="M150 380v-96l76-50 76 50v96z" fill={C.ivoire} />
        <path d="M136 290l90-62 90 62-12 14-78-52-78 52z" fill={C.brique} />
        <path d="M206 380v-54a20 20 0 0 1 40 0v54z" fill={C.brun} />
        <g fill={C.brun}>
          <ellipse cx="90" cy="486" rx="52" ry="38" />
          <ellipse cx="672" cy="486" rx="52" ry="38" />
        </g>
        <path d="M66 450v72M114 450v72M648 450v72M696 450v72" stroke={C.safran} strokeWidth="6" />
      </>
    ),
  },
  magasin: {
    fond: C.ivoire,
    sol: C.brique,
    dessin: (
      <>
        <rect x="20" y="150" width="720" height="24" fill={C.vert} />
        <Rayons
          x={40}
          y={196}
          w={270}
          rangs={5}
          tons={[C.brique, C.safran, C.peche, C.vert, C.corail]}
        />
        <Lampe x={380} l={70} />
        <rect x="450" y="200" width="180" height="200" rx="12" fill={C.peche} />
        <path
          d="M480 232h120M480 268h84"
          stroke={C.brique}
          strokeWidth="10"
          strokeLinecap="round"
        />
        <circle cx="560" cy="336" r="34" fill={C.safran} />
        <path d="M560 420h180v100H560z" fill={C.brun} />
        <path d="M548 404h204v20H548z" fill={C.mocha} />
        <path d="M640 404v-46h64v46z" fill={C.vert} />
      </>
    ),
  },
  reunion: {
    fond: C.sable,
    sol: C.mocha,
    dessin: (
      <>
        <rect x="150" y="150" width="330" height="210" rx="14" fill={C.papier} />
        <g fill={C.brique}>
          <path d="M190 330v-46h36v46z" />
          <path d="M246 330v-78h36v78z" fill={C.safran} />
          <path d="M302 330V220h36v110z" fill={C.vert} />
        </g>
        <path
          d="M190 250l70-40 60 16 90-50"
          fill="none"
          stroke={C.brique}
          strokeWidth="7"
          strokeLinecap="round"
        />
        <circle cx="412" cy="290" r="36" fill={C.peche} />
        <path d="M412 290v-36a36 36 0 0 1 36 36z" fill={C.brique} />
        <Lampe x={560} l={80} />
        <Lampe x={80} l={80} />
        <Plante x={630} k={1.7} />
        <path d="M30 430h100v90H30z" fill={C.brun} />
        <path d="M20 416h120v16H20z" fill={C.mocha} />
      </>
    ),
  },
  mairie: {
    fond: C.peche,
    sol: C.brun,
    dessin: (
      <>
        <path d="M140 250l240-110 240 110z" fill={C.brique} />
        <circle cx="380" cy="208" r="24" fill={C.ivoire} />
        <path d="M380 208v-14M380 208h10" stroke={C.mocha} strokeWidth="4" strokeLinecap="round" />
        <rect x="140" y="250" width="480" height="270" fill={C.ivoire} />
        <path d="M140 250h480v20H140z" fill={C.brun} />
        <g fill={C.papier}>
          <path d="M164 270h30v250h-30zM256 270h30v250h-30zM474 270h30v250h-30zM566 270h30v250h-30z" />
        </g>
        <path d="M330 520V360a50 50 0 0 1 100 0v160z" fill={C.brun} />
        <path d="M208 330h34v70h-34zM518 330h34v70h-34z" fill={C.safran} />
        <path d="M60 520V330" stroke={C.brun} strokeWidth="14" />
        <circle cx="60" cy="300" r="58" fill={C.vert} />
        <path d="M700 520V330" stroke={C.brun} strokeWidth="14" />
        <circle cx="700" cy="300" r="58" fill={C.vert} />
      </>
    ),
  },
  chantier: {
    fond: C.ivoire,
    sol: C.brun,
    dessin: (
      <>
        <circle cx="180" cy="210" r="46" fill={C.safran} />
        <path
          d="M520 520V150M480 170h240M520 150l-60 30M520 150l110 20M560 170v60"
          stroke={C.brique}
          strokeWidth="10"
          fill="none"
        />
        <path d="M536 230h48v34h-48z" fill={C.mocha} />
        <path d="M150 300h280v220H150z" fill={C.corail} />
        <path d="M150 300h280v16H150zM150 400h280v16H150z" fill={C.brun} />
        <Vitres
          x={176}
          y={334}
          n={4}
          m={2}
          w={36}
          h={46}
          dx={26}
          dy={52}
          tons={[C.peche, C.ivoire]}
        />
        <path
          d="M130 520V280M450 520V280M130 350h320M130 450h320"
          stroke={C.mocha}
          strokeWidth="6"
          fill="none"
        />
        <path d="M600 520l22-70h20l22 70z" fill={C.brique} />
        <path d="M611 486h42l5 16h-52z" fill={C.papier} />
        <path d="M40 476h70v44H40zM50 432h50v44H50z" fill={C.brique} />
      </>
    ),
  },
  club: {
    fond: C.brun,
    sol: C.mocha,
    dessin: (
      <>
        <path d="M60 180q160 70 320 0t320 0" fill="none" stroke={C.safran} strokeWidth="4" />
        <g fill={C.safran}>
          <circle cx="140" cy="212" r="10" />
          <circle cx="230" cy="214" r="10" />
          <circle cx="320" cy="200" r="10" />
          <circle cx="440" cy="166" r="10" />
          <circle cx="530" cy="152" r="10" />
          <circle cx="620" cy="160" r="10" />
        </g>
        <path
          d="M150 520V300a60 60 0 0 1 120 0v220zM490 520V300a60 60 0 0 1 120 0v220z"
          fill={C.corail}
        />
        <path
          d="M168 400V302a42 42 0 0 1 84 0v98zM508 400V302a42 42 0 0 1 84 0v98z"
          fill={C.peche}
        />
        <path d="M320 260h120v80H320z" fill={C.ivoire} />
        <path d="M342 288h76M342 312h50" stroke={C.brique} strokeWidth="8" strokeLinecap="round" />
        <path d="M20 440h110v80H20zM640 440h110v80H640z" fill={C.brique} />
        <path d="M44 440c0-24 60-24 60 0zM664 440c0-24 60-24 60 0z" fill={C.safran} />
      </>
    ),
  },
  route: {
    fond: C.vertDoux,
    sol: C.mocha,
    dessin: (
      <>
        {SOLEIL}
        <path d="M0 400l160-150 130 110 140-160 330 200v120H0z" fill={C.vert} />
        <path d="M0 470q200-70 400-20t360-30v100H0z" fill={C.peche} />
        <path d="M150 300h12v220h-12z" fill={C.brun} />
        <path d="M100 250h130l26 26-26 26H100z" fill={C.brique} />
        <path d="M212 322H92l-24 24 24 24h120z" fill={C.safran} />
        <g>
          <path d="M520 440l34-52h104l42 52h34v56H496v-40q0-14 24-16z" fill={C.brique} />
          <path d="M546 438l22-34h36v34zM616 404h36l26 34h-62z" fill={C.ivoire} />
          <circle cx="554" cy="498" r="22" fill={C.mocha} />
          <circle cx="680" cy="498" r="22" fill={C.mocha} />
          <circle cx="554" cy="498" r="8" fill={C.ivoire} />
          <circle cx="680" cy="498" r="8" fill={C.ivoire} />
        </g>
      </>
    ),
  },
  cabinet: {
    fond: C.rose,
    sol: C.brun,
    dessin: (
      <>
        <Rayons x={150} y={160} w={210} rangs={5} tons={[C.brun, C.brique, C.vert, C.or]} />
        <rect x="410" y="170" width="200" height="150" rx="10" fill={C.ivoire} />
        <path
          d="M510 196v84M464 212h92M480 290h60"
          stroke={C.brun}
          strokeWidth="7"
          strokeLinecap="round"
        />
        <path d="M442 250a22 16 0 0 0 44 0zM534 250a22 16 0 0 0 44 0z" fill={C.safran} />
        <path
          d="M464 212l-20 38M464 212l20 38M556 212l-20 38M556 212l20 38"
          stroke={C.brun}
          strokeWidth="3"
        />
        <Lampe x={80} l={100} />
        <Plante x={670} k={1.8} />
        <path d="M24 440h110v80H24z" fill={C.brique} />
      </>
    ),
  },
  studio: {
    fond: C.safran,
    sol: C.brun,
    dessin: (
      <>
        <rect x="150" y="160" width="150" height="190" rx="8" fill={C.ivoire} />
        <circle cx="225" cy="232" r="40" fill={C.brique} />
        <path d="M176 312h98" stroke={C.mocha} strokeWidth="9" strokeLinecap="round" />
        <rect x="330" y="150" width="120" height="120" rx="8" fill={C.vert} />
        <path d="M346 254l40-60 24 34 14-18 16 44z" fill={C.peche} />
        <rect x="480" y="180" width="140" height="170" rx="8" fill={C.papier} />
        <g>
          <circle cx="516" cy="222" r="18" fill={C.brique} />
          <circle cx="572" cy="222" r="18" fill={C.or} />
          <circle cx="516" cy="280" r="18" fill={C.vert} />
          <circle cx="572" cy="280" r="18" fill={C.corail} />
        </g>
        <path d="M40 520l50-230 50 230M58 440h64" stroke={C.brun} strokeWidth="10" fill="none" />
        <rect x="40" y="290" width="100" height="110" fill={C.papier} />
        <Plante x={690} k={1.5} />
      </>
    ),
  },
  gare: {
    fond: C.sable,
    sol: C.mocha,
    dessin: (
      <>
        <path d="M20 300q360-240 720 0v24q-360-220-720 0z" fill={C.brun} />
        <path d="M150 520V262M380 520V196M610 520V262" stroke={C.brun} strokeWidth="12" />
        <circle cx="380" cy="246" r="38" fill={C.papier} />
        <path d="M380 246v-22M380 246h16" stroke={C.mocha} strokeWidth="6" strokeLinecap="round" />
        <path d="M20 340h560q90 0 130 90v90H20z" fill={C.brique} />
        <path d="M20 460h700v16H20z" fill={C.safran} />
        <Vitres x={50} y={366} n={7} m={1} w={54} h={62} dx={20} tons={[C.peche, C.ivoire]} />
        <path d="M610 366h40q34 8 50 62h-90z" fill={C.ivoire} />
      </>
    ),
  },
  marche: {
    fond: C.vertDoux,
    sol: C.brun,
    dessin: (
      <>
        <circle cx="380" cy="190" r="46" fill={C.safran} />
        <path
          d="M150 520V270M330 520V270M430 520V270M612 520V270"
          stroke={C.brun}
          strokeWidth="8"
        />
        <path d="M130 270l24-70h172l24 70zM410 270l24-70h176l24 70z" fill={C.ivoire} />
        <path
          d="M174 270l12-70h34v70zM264 270v-70h34l12 70zM454 270l12-70h34v70zM546 270v-70h34l12 70z"
          fill={C.brique}
        />
        <path d="M140 430h200v90H140zM420 430h204v90H420z" fill={C.corail} />
        <g fill={C.safran}>
          <circle cx="170" cy="420" r="16" />
          <circle cx="204" cy="420" r="16" />
          <circle cx="188" cy="396" r="16" />
        </g>
        <g fill={C.vert}>
          <circle cx="560" cy="418" r="18" />
          <circle cx="596" cy="418" r="18" />
          <circle cx="578" cy="392" r="18" />
        </g>
        <Plante x={70} k={1.5} />
        <Plante x={694} k={1.5} />
      </>
    ),
  },
  campus: {
    fond: C.peche,
    sol: C.vert,
    dessin: (
      <>
        <rect x="150" y="190" width="460" height="330" fill={C.ivoire} />
        <path d="M130 170h500v26H130z" fill={C.brique} />
        <Vitres
          x={180}
          y={226}
          n={6}
          m={3}
          w={44}
          h={52}
          dx={28}
          dy={26}
          tons={[C.safran, C.corail, C.peche]}
        />
        <path d="M66 520V340" stroke={C.brun} strokeWidth="14" />
        <circle cx="66" cy="296" r="66" fill={C.vert} />
        <path d="M700 520V360" stroke={C.brun} strokeWidth="14" />
        <circle cx="700" cy="314" r="62" fill={C.vert} />
        <path d="M600 488h130M600 462h130M618 488v32M712 488v32" stroke={C.brun} strokeWidth="8" />
      </>
    ),
  },
};

/** Les deux vêtements : jamais la couleur du décor, jamais la même couleur l'un que l'autre. */
function tenues(a: NomPersonne, b: NomPersonne, evite?: string): [string, string] {
  const choisir = (voulue: string, refusees: (string | undefined)[]) =>
    [voulue, C.safran, C.vert, C.brique].find((c) => !refusees.includes(c)) ?? voulue;
  const hautA = choisir(ALLURES[a].haut, [evite]);
  return [hautA, choisir(ALLURES[b].haut, [evite, hautA])];
}

function Duo({
  pose,
  a,
  b,
  evite,
}: {
  pose: Pose;
  a: NomPersonne;
  b: NomPersonne;
  evite?: string | undefined;
}) {
  const [hautA, hautB] = tenues(a, b, evite);
  if (pose === "table")
    return (
      <>
        <g fill="none" stroke={C.brun} strokeWidth="7" strokeLinecap="round">
          <path d="M212 408v116M212 478h50M260 478v46M508 408v116M508 478h-50M460 478v46" />
        </g>
        <Humain nom={a} haut={hautA} x={236} assis bras="raconte" />
        <Humain nom={b} haut={hautB} x={484} sens={-1} assis bras="ecoute" />
        <rect x="355" y="436" width="10" height="84" fill={C.mocha} />
        <ellipse cx="360" cy="520" rx="34" ry="6" fill={C.mocha} />
        <rect x="286" y="426" width="148" height="12" rx="6" fill={C.mocha} />
        <Tasse x={318} />
        <Tasse x={410} />
      </>
    );
  if (pose === "main")
    return (
      <>
        <Humain nom={a} haut={hautA} x={290} bras="serre" />
        <Humain nom={b} haut={hautB} x={430} sens={-1} bras="serre" />
      </>
    );
  return (
    <>
      <Humain nom={a} haut={hautA} x={286} bras="tend" />
      <Humain nom={b} haut={hautB} x={436} sens={-1} bras="accueille" />
      <g transform="translate(356 378) rotate(10)">
        <rect x="-19" y="-26" width="38" height="52" rx="4" fill={C.papier} />
        <rect x="-13" y="-20" width="26" height="16" rx="2" fill={C.safran} />
        <path d="M-12 4h24M-12 13h16" stroke={C.brique} strokeWidth="4" strokeLinecap="round" />
      </g>
    </>
  );
}

/** Décors d'une seule grande couleur derrière les personnages. */
const DOMINANTE: Partial<Record<Decor, string>> = { route: C.vert, studio: C.safran };

const FONDS: Record<Pose, string> = { table: C.peche, flyer: C.safran, main: C.corail };

/** Les deux mêmes personnes que dans le haut de page, dans une autre pose. Décor : le texte est à côté. */
export function PetitDuo({ slug, pose }: { slug: string; pose: Pose }) {
  const { a, b, decor } = sceneDe(slug);
  return (
    <svg className="aa-amb-p" viewBox="130 262 460 290" aria-hidden="true" focusable="false">
      <rect x="130" y="262" width="460" height="290" fill={FONDS[pose]} />
      <circle cx="360" cy="420" r="150" fill={C.ivoire} opacity=".55" />
      <rect x="130" y="522" width="460" height="30" fill={C.brun} />
      <Duo pose={pose} a={a} b={b} evite={DOMINANTE[decor]} />
    </svg>
  );
}

export function SceneHumaine({ slug }: { slug: string }) {
  const s = sceneDe(slug);
  const d = DECORS[s.decor];
  return (
    <div className="aa-scene-h">
      <svg
        viewBox="0 0 760 640"
        preserveAspectRatio="xMidYMax slice"
        role="img"
        aria-label={libelleDeScene(s)}
        focusable="false"
      >
        {/* Au téléphone, la feuille agrandit ce groupe : l'image, elle, ne sort jamais de l'écran. */}
        <g className="aa-scene-z">
          <rect width="760" height="640" fill={d.fond} />
          {d.dessin}
          <rect y="520" width="760" height="120" fill={d.sol} />
          <g transform="translate(360 526) scale(1.24) translate(-360 -524)">
            <Duo pose={s.pose} a={s.a} b={s.b} evite={DOMINANTE[s.decor]} />
          </g>
        </g>
      </svg>
    </div>
  );
}
