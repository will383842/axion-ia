/**
 * Scènes des pages d'usage v2027 (portail stagiaire, espace ressources, données personnelles, maintenance) :
 * une illustration PROPRE À CHAQUE PAGE, dessinée en SVG dans le HTML (aucun fichier d'image, aucun JavaScript,
 * aucune requête). Objets de travail seulement (badge, feuille d'émargement, devis, classeur, tableau de suivi) :
 * ni maison, ni salon, ni jardin. Couleurs : jetons de la charte, jamais un code écrit en dur.
 * Décor : `aria-hidden`, le texte de la page dit déjà tout. Dimensions posées (400 × 320) : CLS 0.
 */
import type { ReactNode } from "react";

const C = {
  peche: "var(--color-pep-peche)",
  pecheDoux: "var(--color-terracotta-soft)",
  brique: "var(--color-terracotta)",
  briqueFonce: "var(--color-terracotta-deep)",
  safran: "var(--color-pep-safran)",
  mocha: "var(--color-mocha)",
  papier: "var(--color-paper)",
  sable: "var(--color-sand)",
  sableFonce: "var(--color-sand-deep)",
  vert: "var(--color-pep-vert)",
  vertDoux: "var(--color-pep-vert-soft)",
  mandarine: "var(--color-pep-mandarine)",
  ivoire: "var(--color-bg)",
} as const;

const TRAIT = {
  stroke: C.mocha,
  strokeWidth: 4,
  strokeLinejoin: "round",
  strokeLinecap: "round",
} as const;

/** Aplat de fond : chaque scène choisit sa forme et son inclinaison (rien de « trop droit »). */
function Fond({
  forme = "carte",
  angle = -4,
  soleil = [322, 66],
}: {
  forme?: "carte" | "disque" | "galet";
  angle?: number;
  soleil?: readonly [number, number] | null;
}) {
  return (
    <>
      {forme === "disque" ? (
        <circle cx="200" cy="166" r="142" fill={C.peche} />
      ) : forme === "galet" ? (
        <path
          d="M64 150c0-70 62-118 146-118s136 40 136 118-44 138-142 138S64 232 64 150z"
          fill={C.peche}
          transform={`rotate(${angle} 200 160)`}
        />
      ) : (
        <rect
          x="44"
          y="34"
          width="312"
          height="254"
          rx="40"
          fill={C.peche}
          transform={`rotate(${angle} 200 160)`}
        />
      )}
      {soleil ? <circle cx={soleil[0]} cy={soleil[1]} r="32" fill={C.safran} /> : null}
    </>
  );
}

/** Lignes de texte figurées. */
function Lignes({
  x,
  y,
  largeurs,
  pas = 16,
  couleur = C.sableFonce,
}: {
  x: number;
  y: number;
  largeurs: ReadonlyArray<number>;
  pas?: number;
  couleur?: string;
}) {
  return (
    <>
      {largeurs.map((l, i) => (
        <rect key={i} x={x} y={y + i * pas} width={l} height="7" rx="3.5" fill={couleur} />
      ))}
    </>
  );
}

function Coche({
  cx,
  cy,
  r = 20,
  fond = C.vert,
}: {
  cx: number;
  cy: number;
  r?: number;
  fond?: string;
}) {
  const k = r / 20;
  return (
    <>
      <circle cx={cx} cy={cy} r={r} fill={fond} />
      <path
        d={`M${cx - 9 * k} ${cy + 1 * k}l${6 * k} ${6 * k} ${12 * k} -${13 * k}`}
        fill="none"
        stroke={C.papier}
        strokeWidth={4 * k}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  );
}

function Paraphe({ d }: { d: string }) {
  return <path d={d} fill="none" stroke={C.brique} strokeWidth="4" strokeLinecap="round" />;
}

function Stylo({ x, y, angle }: { x: number; y: number; angle: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle})`}>
      <rect x="-7" y="-78" width="14" height="66" rx="5" fill={C.mocha} />
      <rect x="-7" y="-78" width="14" height="14" rx="5" fill={C.safran} />
      <path d="M-7 -12h14L0 6z" fill={C.brique} />
    </g>
  );
}

const SCENES = {
  /* Portail : demander son accès. Le badge personnel sort de l'enveloppe. */
  acces: (
    <>
      <Fond angle={-4} />
      <path d="M84 168 200 86l116 82" fill={C.sable} {...TRAIT} />
      <g transform="rotate(5 200 130)">
        <rect x="140" y="52" width="120" height="156" rx="14" fill={C.papier} {...TRAIT} />
        <path
          d="M140 92V66a14 14 0 0 1 14-14h92a14 14 0 0 1 14 14v26z"
          fill={C.brique}
          {...TRAIT}
        />
        <rect x="184" y="62" width="32" height="10" rx="5" fill={C.papier} />
        <circle cx="200" cy="128" r="20" fill={C.peche} />
        <Lignes x={164} y={160} largeurs={[72, 48]} pas={15} />
      </g>
      <path d="M84 168 200 244l116-76v112H84z" fill={C.papier} {...TRAIT} />
      <path d="M84 280 164 218M316 280l-80-62" fill="none" {...TRAIT} />
      <g transform="rotate(-6 318 222)">
        <rect x="274" y="204" width="92" height="38" rx="19" fill={C.mocha} />
        <path
          d="M296 223h10M304 216h6a7 7 0 0 1 0 14h-6M298 230h-6a7 7 0 0 1 0-14h6"
          fill="none"
          stroke={C.safran}
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        <Lignes x={322} y={220} largeurs={[28]} couleur={C.ivoire} />
      </g>
    </>
  ),

  /* Portail : lien expiré. Le calendrier des 90 jours et le maillon rompu. */
  expire: (
    <>
      <Fond forme="disque" soleil={[86, 84]} />
      <g transform="rotate(-5 200 160)">
        <rect x="112" y="66" width="176" height="186" rx="20" fill={C.papier} {...TRAIT} />
        <path
          d="M112 114V86a20 20 0 0 1 20-20h136a20 20 0 0 1 20 20v28z"
          fill={C.brique}
          {...TRAIT}
        />
        <path d="M152 52v30M248 52v30" fill="none" {...TRAIT} strokeWidth={7} />
        <text
          x="200"
          y="196"
          textAnchor="middle"
          fontWeight="800"
          fontSize="76"
          letterSpacing="-3"
          fill={C.mocha}
        >
          90
        </text>
        <text
          x="200"
          y="230"
          textAnchor="middle"
          fontWeight="800"
          fontSize="22"
          fill={C.briqueFonce}
        >
          jours
        </text>
      </g>
      <g fill="none" strokeWidth="12" strokeLinecap="round">
        <path d="M262 256a24 24 0 0 1 34-34l14 14" stroke={C.mocha} />
        <path
          d="M352 242a24 24 0 0 1-34 34l-10-10"
          stroke={C.mandarine}
          transform="translate(8 18)"
        />
      </g>
      <path
        d="M322 208l10-16M340 220l18-6"
        stroke={C.mocha}
        strokeWidth="4"
        strokeLinecap="round"
      />
    </>
  ),

  /* Portail : émargement. La feuille de présence, deux demi-journées signées, la troisième à signer. */
  emargement: (
    <>
      <Fond angle={3} soleil={[80, 78]} />
      <rect x="104" y="52" width="192" height="236" rx="18" fill={C.papier} {...TRAIT} />
      <rect x="164" y="36" width="72" height="32" rx="10" fill={C.mocha} />
      <Lignes x={128} y={90} largeurs={[96]} couleur={C.mocha} />
      {[0, 1, 2].map((i) => (
        <g key={i} transform={`translate(0 ${i * 56})`}>
          <rect
            x="124"
            y="114"
            width="152"
            height="46"
            rx="10"
            fill={i === 2 ? C.pecheDoux : C.ivoire}
            stroke={i === 2 ? C.brique : C.sableFonce}
            strokeWidth={i === 2 ? 3 : 2}
            strokeDasharray={i === 2 ? "7 6" : undefined}
          />
          <rect x="136" y="133" width="40" height="7" rx="3.5" fill={C.sableFonce} />
        </g>
      ))}
      <Paraphe d="M190 142c8-14 14-14 16-2s8 10 14-2 12-8 16 2 12 4 22-4" />
      <Paraphe d="M192 198c6-12 12-16 18-4s10 8 12-4 10-10 14 2 10 6 20 0" />
      <Stylo x={252} y={262} angle={38} />
      <Coche cx={300} cy={74} r={24} />
    </>
  ),

  /* Portail : confirmation de présence. Le jour de la formation entouré, oui ou non. */
  presence: (
    <>
      <Fond forme="galet" angle={8} soleil={[318, 250]} />
      <rect x="92" y="62" width="184" height="176" rx="18" fill={C.papier} {...TRAIT} />
      <path d="M92 104V80a18 18 0 0 1 18-18h148a18 18 0 0 1 18 18v24z" fill={C.mocha} />
      <path d="M130 50v26M238 50v26" fill="none" {...TRAIT} strokeWidth={7} />
      {[0, 1, 2].map((l) =>
        [0, 1, 2, 3, 4].map((c) =>
          l === 1 && c === 2 ? null : (
            <circle
              key={`${l}-${c}`}
              cx={120 + c * 32}
              cy={132 + l * 34}
              r="8"
              fill={C.sableFonce}
            />
          ),
        ),
      )}
      <circle cx="184" cy="166" r="22" fill="none" stroke={C.brique} strokeWidth="5" />
      <circle cx="184" cy="166" r="9" fill={C.brique} />
      <g transform="rotate(-6 300 110)">
        <rect x="252" y="86" width="104" height="50" rx="25" fill={C.vert} />
        <text x="304" y="120" textAnchor="middle" fontWeight="800" fontSize="26" fill={C.papier}>
          Oui
        </text>
      </g>
      <g transform="rotate(5 300 180)">
        <rect
          x="262"
          y="156"
          width="92"
          height="46"
          rx="23"
          fill={C.papier}
          {...TRAIT}
          strokeWidth={3}
        />
        <text x="308" y="187" textAnchor="middle" fontWeight="800" fontSize="22" fill={C.mocha}>
          Non
        </text>
      </g>
    </>
  ),

  /* Portail : enquête de l'entreprise cliente. Cinq étoiles dans une bulle, et les réponses qui s'additionnent. */
  enquete: (
    <>
      <Fond angle={5} soleil={[84, 232]} />
      <path
        d="M78 84a22 22 0 0 1 22-22h200a22 22 0 0 1 22 22v84a22 22 0 0 1-22 22H196l-40 36v-36h-56a22 22 0 0 1-22-22z"
        fill={C.papier}
        {...TRAIT}
      />
      {[0, 1, 2, 3, 4].map((i) => (
        <path
          key={i}
          transform={`translate(${112 + i * 44} 126) scale(1.45)`}
          d="M0-13l3.8 8 8.7 1.2-6.3 6.1 1.5 8.7L0 6.9-7.7 11l1.5-8.7-6.3-6.1 8.7-1.2z"
          fill={i < 4 ? C.safran : C.sableFonce}
          stroke={C.mocha}
          strokeWidth="2"
          strokeLinejoin="round"
        />
      ))}
      <g transform="rotate(-4 280 244)">
        <rect x="216" y="204" width="132" height="84" rx="16" fill={C.mocha} />
        {[30, 46, 22, 56].map((h, i) => (
          <rect
            key={i}
            x={236 + i * 26}
            y={274 - h}
            width="16"
            height={h}
            rx="5"
            fill={i === 3 ? C.safran : C.peche}
          />
        ))}
      </g>
    </>
  ),

  /* Portail : devis à signer. Le devis, son total, le paraphe et le tampon « Bon pour accord ». */
  devis: (
    <>
      <Fond angle={-6} soleil={[78, 70]} />
      <g transform="rotate(3 190 164)">
        <rect x="96" y="40" width="188" height="248" rx="14" fill={C.papier} {...TRAIT} />
        <text x="118" y="82" fontWeight="800" fontSize="26" fill={C.mocha}>
          Devis
        </text>
        <rect x="228" y="60" width="36" height="24" rx="6" fill={C.brique} />
        <Lignes x={118} y={106} largeurs={[146, 120, 136, 96]} pas={18} />
        <rect x="118" y="186" width="146" height="34" rx="9" fill={C.pecheDoux} />
        <rect x="130" y="200" width="44" height="7" rx="3.5" fill={C.briqueFonce} />
        <rect x="208" y="198" width="44" height="11" rx="5" fill={C.mocha} />
        <path d="M118 266h146" stroke={C.sableFonce} strokeWidth="3" strokeLinecap="round" />
        <Paraphe d="M128 256c8-16 16-18 20-4s10 12 16-4 14-10 18 4 14 6 26-6" />
      </g>
      <g transform="rotate(-14 304 124)">
        <ellipse
          cx="304"
          cy="124"
          rx="62"
          ry="40"
          fill={C.ivoire}
          stroke={C.vert}
          strokeWidth="5"
        />
        <ellipse cx="304" cy="124" rx="52" ry="31" fill="none" stroke={C.vert} strokeWidth="2" />
        <text x="304" y="120" textAnchor="middle" fontWeight="800" fontSize="16" fill={C.vert}>
          BON POUR
        </text>
        <text x="304" y="140" textAnchor="middle" fontWeight="800" fontSize="16" fill={C.vert}>
          ACCORD
        </text>
      </g>
      <Stylo x={306} y={286} angle={-52} />
    </>
  ),

  /* Espace stagiaire, « À faire » : la liste du jour, deux lignes cochées, une à traiter. */
  afaire: (
    <>
      <Fond angle={4} soleil={[72, 92]} />
      <rect x="92" y="50" width="204" height="226" rx="20" fill={C.papier} {...TRAIT} />
      <rect x="92" y="50" width="204" height="44" rx="20" fill={C.mocha} />
      <rect x="92" y="76" width="204" height="18" fill={C.mocha} />
      <Lignes x={114} y={68} largeurs={[84]} couleur={C.ivoire} />
      {[0, 1].map((i) => (
        <g key={i}>
          <Coche cx={128} cy={128 + i * 50} r={16} />
          <Lignes x={158} y={124 + i * 50} largeurs={[108 - i * 22]} />
        </g>
      ))}
      <rect x="108" y="204" width="172" height="52" rx="14" fill={C.pecheDoux} />
      <circle cx="128" cy="230" r="14" fill={C.papier} stroke={C.brique} strokeWidth="4" />
      <Lignes x={158} y={226} largeurs={[92]} couleur={C.briqueFonce} />
      <g transform="rotate(9 318 196)">
        <rect x="276" y="150" width="88" height="88" rx="10" fill={C.safran} />
        <Lignes x={290} y={176} largeurs={[58, 40, 50]} pas={16} couleur={C.mocha} />
      </g>
    </>
  ),

  /* Espace stagiaire, « Mes formations » : l'écran de la salle et la frise des journées. */
  formations: (
    <>
      <Fond forme="galet" angle={-10} soleil={[324, 84]} />
      <rect x="84" y="50" width="216" height="140" rx="16" fill={C.mocha} />
      <path
        d="M108 162c26-4 34-34 60-36s28 20 50 10 30-44 58-52"
        fill="none"
        stroke={C.safran}
        strokeWidth="6"
        strokeLinecap="round"
      />
      <circle cx="276" cy="84" r="8" fill={C.papier} />
      <Lignes x={108} y={72} largeurs={[70, 44]} pas={15} couleur={C.peche} />
      <path d="M192 190v24M150 216h84" fill="none" {...TRAIT} strokeWidth={6} />
      <path d="M80 258h240" stroke={C.mocha} strokeWidth="5" strokeLinecap="round" />
      <Coche cx={112} cy={258} r={16} />
      <circle cx="200" cy="258" r="18" fill={C.brique} stroke={C.papier} strokeWidth="5" />
      <circle cx="288" cy="258" r="13" fill={C.papier} {...TRAIT} />
      <path
        d="M200 240v-22h30l-8 9 8 9h-30"
        fill={C.safran}
        stroke={C.mocha}
        strokeWidth="3"
        strokeLinejoin="round"
      />
    </>
  ),

  /* Espace stagiaire, « Mes documents » : la pile de pièces et l'attestation scellée. */
  documents: (
    <>
      <Fond angle={-3} soleil={[84, 246]} />
      <rect
        x="132"
        y="52"
        width="170"
        height="216"
        rx="14"
        fill={C.sable}
        {...TRAIT}
        transform="rotate(10 217 160)"
      />
      <rect
        x="118"
        y="50"
        width="170"
        height="216"
        rx="14"
        fill={C.ivoire}
        {...TRAIT}
        transform="rotate(3 203 158)"
      />
      <g transform="rotate(-5 190 160)">
        <rect x="104" y="48" width="170" height="220" rx="14" fill={C.papier} {...TRAIT} />
        <Lignes x={126} y={76} largeurs={[92]} couleur={C.mocha} />
        <Lignes x={126} y={104} largeurs={[126, 110, 120, 84]} pas={17} />
        <path
          d="M222 236l-10 40 18-12 18 12-10-40"
          fill={C.brique}
          stroke={C.mocha}
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <Coche cx={230} cy={216} r={30} fond={C.safran} />
        <circle cx="230" cy="216" r="30" fill="none" stroke={C.mocha} strokeWidth="4" />
      </g>
    </>
  ),

  /* Espace stagiaire, « Mes supports » : les diapositives du jour et le cahier d'exercices. */
  supports: (
    <>
      <Fond forme="disque" soleil={[318, 70]} />
      <rect x="96" y="70" width="208" height="136" rx="14" fill={C.mocha} />
      <rect x="112" y="86" width="176" height="104" rx="6" fill={C.papier} />
      <Lignes x={126} y={102} largeurs={[72]} couleur={C.mocha} />
      {[26, 44, 34, 58].map((h, i) => (
        <rect
          key={i}
          x={130 + i * 24}
          y={178 - h}
          width="15"
          height={h}
          rx="4"
          fill={i === 3 ? C.brique : C.peche}
        />
      ))}
      <circle cx="254" cy="146" r="20" fill={C.safran} />
      <path d="M70 222h260l-16 22H86z" fill={C.sable} {...TRAIT} />
      <g transform="rotate(-8 136 262)">
        <rect x="84" y="244" width="112" height="40" rx="8" fill={C.brique} {...TRAIT} />
        <rect x="96" y="256" width="52" height="7" rx="3.5" fill={C.papier} />
      </g>
    </>
  ),

  /* Espace stagiaire, « Mon compte » : le badge nominatif et ses réglages. */
  compte: (
    <>
      <Fond angle={6} soleil={[86, 76]} />
      <path d="M200 20v40" stroke={C.mocha} strokeWidth="6" strokeLinecap="round" />
      <g transform="rotate(-4 200 170)">
        <rect x="110" y="56" width="180" height="230" rx="20" fill={C.papier} {...TRAIT} />
        <rect x="180" y="68" width="40" height="12" rx="6" fill={C.mocha} />
        <circle cx="200" cy="138" r="38" fill={C.peche} />
        <circle cx="200" cy="126" r="14" fill={C.brique} />
        <path d="M174 164a26 22 0 0 1 52 0" fill={C.brique} />
        <Lignes x={150} y={194} largeurs={[100]} couleur={C.mocha} />
        <rect x="134" y="222" width="56" height="28" rx="14" fill={C.vert} />
        <circle cx="176" cy="236" r="10" fill={C.papier} />
        <rect x="210" y="222" width="56" height="28" rx="14" fill={C.sableFonce} />
        <circle cx="224" cy="236" r="10" fill={C.papier} />
      </g>
    </>
  ),

  /* Espace ressources : l'étagère de classeurs de l'entreprise, un livrable sorti du rang. */
  ressources: (
    <>
      <Fond angle={-5} soleil={[324, 74]} />
      <path d="M60 268h280" stroke={C.mocha} strokeWidth="8" strokeLinecap="round" />
      {(
        [
          [84, 96, C.mocha],
          [132, 112, C.brique],
          [276, 104, C.vert],
        ] as const
      ).map(([x, y, f]) => (
        <g key={x}>
          <rect x={x} y={y} width="40" height={264 - y} rx="7" fill={f} />
          <rect x={x + 9} y={y + 18} width="22" height="34" rx="4" fill={C.papier} />
          <circle cx={x + 20} cy="236" r="7" fill="none" stroke={C.papier} strokeWidth="3" />
        </g>
      ))}
      <g transform="rotate(-9 226 150)">
        <rect x="182" y="56" width="88" height="190" rx="9" fill={C.papier} {...TRAIT} />
        <Lignes x={196} y={78} largeurs={[46]} couleur={C.mocha} />
        <Lignes x={196} y={100} largeurs={[60, 52, 58, 40]} pas={15} />
        <rect x="196" y="172" width="60" height="44" rx="8" fill={C.pecheDoux} />
        <path
          d="M206 206l12-14 10 8 16-18"
          fill="none"
          stroke={C.brique}
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
      <circle cx="300" cy="216" r="26" fill={C.safran} stroke={C.mocha} strokeWidth="4" />
      <path
        d="M300 204v22M290 218l10 10 10-10"
        fill="none"
        stroke={C.mocha}
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),

  /* Espace ressources, connexion : un lien reçu par e-mail ouvre le cadenas, sans mot de passe. */
  connexion: (
    <>
      <Fond forme="galet" angle={12} soleil={[92, 82]} />
      <rect x="70" y="150" width="150" height="104" rx="14" fill={C.papier} {...TRAIT} />
      <path d="M70 164l75 52 75-52" fill="none" {...TRAIT} />
      <path
        d="M204 150c20-44 50-58 86-54"
        fill="none"
        stroke={C.mocha}
        strokeWidth="4"
        strokeLinecap="round"
        strokeDasharray="2 12"
      />
      <path
        d="M268 132V104a30 30 0 0 1 60 0"
        fill="none"
        stroke={C.mocha}
        strokeWidth="12"
        strokeLinecap="round"
        transform="rotate(18 268 132)"
      />
      <rect x="240" y="130" width="116" height="100" rx="20" fill={C.brique} {...TRAIT} />
      <circle cx="298" cy="170" r="13" fill={C.papier} />
      <path d="M298 176v22" stroke={C.papier} strokeWidth="9" strokeLinecap="round" />
      <g transform="rotate(-8 150 112)">
        <rect x="100" y="92" width="100" height="40" rx="20" fill={C.mocha} />
        <path
          d="M124 112h12M134 104h7a8 8 0 0 1 0 16h-7M126 120h-7a8 8 0 0 1 0-16h7"
          fill="none"
          stroke={C.safran}
          strokeWidth="4"
          strokeLinecap="round"
        />
        <Lignes x={156} y={109} largeurs={[30]} couleur={C.ivoire} />
      </g>
    </>
  ),

  /* Vérification d'attestation : le document passé à la loupe. */
  attestation: (
    <>
      <Fond angle={4} soleil={[78, 250]} />
      <g transform="rotate(-4 190 150)">
        <rect x="66" y="64" width="250" height="176" rx="14" fill={C.papier} {...TRAIT} />
        <rect
          x="80"
          y="78"
          width="222"
          height="148"
          rx="8"
          fill="none"
          stroke={C.sableFonce}
          strokeWidth="3"
        />
        <Lignes x={132} y={102} largeurs={[118]} couleur={C.mocha} />
        <Lignes x={104} y={130} largeurs={[174, 150, 120]} pas={18} />
        <path d="M112 206h70" stroke={C.mocha} strokeWidth="3" strokeLinecap="round" />
        <Paraphe d="M118 200c6-12 12-12 16-2s8 8 12-2 10-6 14 2 8 2 16-4" />
      </g>
      <path d="M310 246l44 44" stroke={C.mocha} strokeWidth="16" strokeLinecap="round" />
      <circle cx="270" cy="204" r="54" fill={C.ivoire} stroke={C.mocha} strokeWidth="8" />
      <Coche cx={270} cy={204} r={36} />
    </>
  ),

  /* Désabonnement : l'interrupteur de la lettre, coupé d'un geste. */
  desabonnement: (
    <>
      <Fond angle={-7} soleil={[320, 240]} />
      {[0, 1, 2].map((i) => (
        <g
          key={i}
          transform={`translate(${i * 22} ${i * -18}) rotate(${-10 + i * 6} 150 200)`}
          opacity={i === 2 ? 1 : 0.55}
        >
          <rect x="70" y="150" width="160" height="108" rx="12" fill={C.papier} {...TRAIT} />
          <path d="M70 164l80 54 80-54" fill="none" {...TRAIT} />
        </g>
      ))}
      <g transform="rotate(6 270 96)">
        <rect x="196" y="58" width="150" height="76" rx="38" fill={C.mocha} />
        <circle cx="236" cy="96" r="28" fill={C.papier} />
        <path
          d="M226 86l20 20M246 86l-20 20"
          stroke={C.brique}
          strokeWidth="5"
          strokeLinecap="round"
        />
        <Lignes x={282} y={92} largeurs={[40]} couleur={C.sableFonce} />
      </g>
    </>
  ),

  /* Opposition au vivier : la candidature retirée du classeur des candidats. */
  vivier: (
    <>
      <Fond forme="disque" soleil={[320, 72]} />
      <rect x="80" y="168" width="220" height="116" rx="14" fill={C.mocha} />
      <rect x="150" y="214" width="80" height="22" rx="11" fill={C.safran} />
      <path d="M96 168l10-28h168l10 28" fill={C.sable} {...TRAIT} />
      {[0, 1].map((i) => (
        <rect
          key={i}
          x={112 + i * 18}
          y={128 - i * 6}
          width="150"
          height="40"
          rx="6"
          fill={i ? C.sableFonce : C.sable}
          stroke={C.mocha}
          strokeWidth="3"
        />
      ))}
      <g transform="rotate(8 220 100)">
        <path d="M150 52h52l12 14h74a10 10 0 0 1 10 10v84H150z" fill={C.papier} {...TRAIT} />
        <circle cx="186" cy="104" r="14" fill={C.peche} />
        <path d="M168 140a18 16 0 0 1 36 0" fill={C.brique} />
        <Lignes x={218} y={96} largeurs={[58, 44, 52]} pas={16} />
      </g>
      <path
        d="M318 150c20-18 24-44 10-68M318 68l12 12 4-18"
        fill="none"
        stroke={C.brique}
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),

  /* Mes données : la fiche personnelle et ses six droits autour. */
  mesDonnees: (
    <>
      <Fond forme="disque" soleil={null} />
      <circle
        cx="200"
        cy="166"
        r="118"
        fill="none"
        stroke={C.mocha}
        strokeWidth="3"
        strokeDasharray="3 11"
        strokeLinecap="round"
      />
      <g transform="rotate(-4 200 166)">
        <rect x="140" y="96" width="120" height="140" rx="16" fill={C.papier} {...TRAIT} />
        <circle cx="200" cy="140" r="20" fill={C.peche} />
        <circle cx="200" cy="134" r="8" fill={C.brique} />
        <path d="M186 154a14 12 0 0 1 28 0" fill={C.brique} />
        <Lignes x={164} y={180} largeurs={[72, 54, 64]} pas={15} />
      </g>
      {(
        [
          [200, 48, C.brique],
          [302, 107, C.safran],
          [302, 225, C.vert],
          [200, 284, C.mocha],
          [98, 225, C.safran],
          [98, 107, C.vert],
        ] as const
      ).map(([x, y, f], i) => (
        <g key={`${x}-${y}`}>
          <circle cx={x} cy={y} r="24" fill={f} stroke={C.ivoire} strokeWidth="5" />
          <text
            x={x}
            y={y + 8}
            textAnchor="middle"
            fontWeight="800"
            fontSize="22"
            fill={f === C.safran ? C.mocha : C.papier}
          >
            {i + 1}
          </text>
        </g>
      ))}
    </>
  ),

  /* Export des données : le fichier qui descend dans la bannette. */
  exportDonnees: (
    <>
      <Fond angle={5} soleil={[84, 84]} />
      <g transform="rotate(-5 200 120)">
        <path d="M138 30h88l40 40v136H138z" fill={C.papier} {...TRAIT} />
        <path d="M226 30v40h40" fill={C.sable} {...TRAIT} />
        <text x="202" y="124" textAnchor="middle" fontWeight="800" fontSize="46" fill={C.brique}>
          {"{ }"}
        </text>
        <Lignes x={162} y={150} largeurs={[80, 60]} pas={16} />
      </g>
      <path
        d="M306 96v84M282 158l24 24 24-24"
        fill="none"
        stroke={C.mocha}
        strokeWidth="8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M78 214h56l18 26h96l18-26h56v52a16 16 0 0 1-16 16H94a16 16 0 0 1-16-16z"
        fill={C.mocha}
      />
      <rect x="170" y="256" width="60" height="10" rx="5" fill={C.safran} />
    </>
  ),

  /* Maintenance : l'atelier. Un rouage, une clé, la barre d'avancement. */
  maintenance: (
    <>
      <Fond forme="galet" angle={-6} soleil={[322, 80]} />
      <g transform="translate(168 150)">
        {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
          <rect
            key={a}
            x="-14"
            y="-88"
            width="28"
            height="36"
            rx="7"
            fill={C.mocha}
            transform={`rotate(${a})`}
          />
        ))}
        <circle r="66" fill={C.mocha} />
        <circle r="28" fill={C.peche} />
      </g>
      <g transform="rotate(38 270 190)">
        <rect x="258" y="120" width="24" height="150" rx="10" fill={C.brique} {...TRAIT} />
        <path d="M244 90a30 30 0 1 0 52 0v26h-52z" fill={C.brique} {...TRAIT} />
      </g>
      <rect x="84" y="258" width="232" height="30" rx="15" fill={C.papier} {...TRAIT} />
      <rect x="92" y="266" width="140" height="14" rx="7" fill={C.safran} />
    </>
  ),

  /* Confirmation de la lettre : la lettre glissée dans la bannette de l'entreprise, cochée. */
  lettre: (
    <>
      <Fond angle={-4} soleil={[82, 82]} />
      <g transform="rotate(4 200 120)">
        <rect x="124" y="40" width="152" height="170" rx="12" fill={C.papier} {...TRAIT} />
        <rect x="142" y="58" width="50" height="14" rx="7" fill={C.brique} />
        <Lignes x={142} y={90} largeurs={[116, 100, 108, 76]} pas={17} />
      </g>
      <path
        d="M74 176l126 84 126-84v96a14 14 0 0 1-14 14H88a14 14 0 0 1-14-14z"
        fill={C.papier}
        {...TRAIT}
      />
      <path d="M74 286l92-70M326 286l-92-70" fill="none" {...TRAIT} />
      <Coche cx={312} cy={166} r={30} />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type NomSceneUsage = keyof typeof SCENES;

/** Illustration de la page. `prioritaire` n'a pas de sens ici : le SVG est dans le HTML, il s'affiche avec le texte. */
export function SceneUsage({ nom, classe = "us-scene" }: { nom: NomSceneUsage; classe?: string }) {
  return (
    <svg
      className={classe}
      viewBox="0 0 400 320"
      width="400"
      height="320"
      aria-hidden="true"
      focusable="false"
    >
      {SCENES[nom]}
    </svg>
  );
}
