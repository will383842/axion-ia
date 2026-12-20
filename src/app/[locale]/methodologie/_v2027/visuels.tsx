import Link from "next/link";

/**
 * Visuels de la Méthodologie : ceux de la maquette (SVG sur mesure, `viewBox` fixe, jamais déformés), couleurs en
 * jetons de la charte (`var(--color-…)`), jamais de hex. Les pictogrammes (trait 1,75, 24 px) sont posés en SVG
 * inline : seul le pictogramme utilisé est émis (pas de sprite recopié dans la page).
 */
const TRAITS = {
  search: ["m16 16 4.5 4.5"],
  doc: ["M6 3h8l4 4v14H6z", "M14 3v4h4M9 12h6M9 16h6"],
  mail: ["m4 7 8 6 8-6"],
  clock: ["M12 7v5.5l3.5 2"],
  compass: ["m15.5 8.5-2 5-5 2 2-5z"],
  chart: ["M4 20V5M4 20h16", "M8 16v-4M12 16V8M16 16v-6"],
  users: [
    "M2.5 20c.5-3.5 3-5.5 6.5-5.5s6 2 6.5 5.5",
    "M16 5a3.3 3.3 0 0 1 0 6.2M18 14.8c2 .6 3.2 2.3 3.5 5.2",
  ],
  sun: [
    "M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.2 5.2 7 7M17 17l1.8 1.8M5.2 18.8 7 17M17 7l1.8-1.8",
  ],
  cal: ["M3.5 10h17M8 3v4M16 3v4"],
  plug: ["M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4"],
  gauge: ["M4 17a8 8 0 1 1 16 0", "m12 17 4-6"],
  lock: ["M8 10.5V8a4 4 0 0 1 8 0v2.5"],
  list: ["M9 6h11M9 12h11M9 18h11M4.5 6h0M4.5 12h0M4.5 18h0"],
  repeat: [
    "M4 12a8 8 0 0 1 13.5-5.8L20 8.5M20 4v4.5h-4.5M20 12a8 8 0 0 1-13.5 5.8L4 15.5M4 20v-4.5h4.5",
  ],
  euro: ["M17 6.5a6 6 0 1 0 0 11M4 10h9M4 14h9"],
  target: [],
} as const;

export type NomIcone = keyof typeof TRAITS;

/** Formes pleines propres à certains pictogrammes (cercles, rectangles). */
function Formes({ nom }: { nom: NomIcone }) {
  switch (nom) {
    case "search":
      return <circle cx="11" cy="11" r="6.5" />;
    case "mail":
      return <rect x="3" y="5" width="18" height="14" rx="2.5" />;
    case "clock":
    case "compass":
      return <circle cx="12" cy="12" r="9" />;
    case "users":
      return <circle cx="9" cy="8" r="3.5" />;
    case "sun":
      return <circle cx="12" cy="12" r="4" />;
    case "cal":
      return <rect x="3.5" y="5" width="17" height="15" rx="2.5" />;
    case "lock":
      return <rect x="5" y="10.5" width="14" height="10" rx="2.5" />;
    case "target":
      return (
        <>
          <circle cx="12" cy="12" r="9" />
          <circle cx="12" cy="12" r="5" />
          <circle cx="12" cy="12" r="1.2" />
        </>
      );
    default:
      return null;
  }
}

export function Icone({ nom, classe = "pg-i" }: { nom: NomIcone; classe?: string }) {
  return (
    <svg className={classe} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <Formes nom={nom} />
        {TRAITS[nom].map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
    </svg>
  );
}

/** Flèche du bouton plein (maquette : `#i-arrow`). */
export function Fleche() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path
        d="M5 12h14M13 6l6 6-6 6"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Visuel de tête : quatre tuiles numérotées reliées par un chemin en U (maquette). */
export function RouteMethode() {
  return (
    <svg
      viewBox="-30 -30 700 560"
      role="img"
      aria-label="Quatre étapes reliées par un chemin : 1 la Journée IA, 2 le rapport, 3 la mise en place, 4 les gains."
      focusable="false"
    >
      <rect x="-28" y="-28" width="696" height="556" rx="48" fill="var(--color-terracotta-soft)" />
      <g fontFamily="Manrope,system-ui,sans-serif" fontWeight="800">
        <path
          d="M298 116H338"
          fill="none"
          stroke="var(--color-terracotta)"
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray="2 14"
        />
        <path
          d="M328 104l12 12-12 12"
          fill="none"
          stroke="var(--color-terracotta)"
          strokeWidth="8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M488 228V262"
          fill="none"
          stroke="var(--color-terracotta)"
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray="2 14"
        />
        <path
          d="M476 252l12 12 12-12"
          fill="none"
          stroke="var(--color-terracotta)"
          strokeWidth="8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M342 384H302"
          fill="none"
          stroke="var(--color-terracotta)"
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray="2 14"
        />
        <path
          d="M312 372l-12 12 12 12"
          fill="none"
          stroke="var(--color-terracotta)"
          strokeWidth="8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <g>
          <rect
            x="8"
            y="8"
            width="288"
            height="214"
            rx="28"
            fill="var(--color-paper)"
            stroke="var(--color-ink)"
            strokeWidth="5"
          />
          <g transform="translate(76 30)">
            <path
              d="M14 118V54l62-34 62 34v64z"
              fill="var(--color-paper)"
              stroke="var(--color-ink)"
              strokeWidth="6"
              strokeLinejoin="round"
            />
            <rect x="38" y="64" width="28" height="26" rx="4" fill="var(--color-pep-safran)" />
            <rect x="86" y="64" width="28" height="26" rx="4" fill="var(--color-pep-safran)" />
            <rect x="62" y="92" width="28" height="26" rx="4" fill="var(--color-ink)" />
          </g>
          <circle
            cx="44"
            cy="44"
            r="30"
            fill="var(--color-terracotta)"
            stroke="var(--color-paper)"
            strokeWidth="5"
          />
          <text x="44" y="57" fill="var(--color-paper)" fontSize="38" textAnchor="middle">
            1
          </text>
          <text x="152" y="198" fill="var(--color-ink)" fontSize="38" textAnchor="middle">
            Journée IA
          </text>
        </g>
        <g>
          <rect
            x="344"
            y="8"
            width="288"
            height="214"
            rx="28"
            fill="var(--color-paper)"
            stroke="var(--color-ink)"
            strokeWidth="5"
          />
          <g transform="translate(412 30)">
            <rect
              x="20"
              y="14"
              width="96"
              height="108"
              rx="10"
              fill="var(--color-paper)"
              stroke="var(--color-ink)"
              strokeWidth="6"
            />
            <path
              d="M38 44h60M38 66h60M38 88h34"
              stroke="var(--color-sand)"
              strokeWidth="9"
              strokeLinecap="round"
            />
            <circle cx="112" cy="104" r="26" fill="var(--color-ink)" />
            <text x="112" y="116" textAnchor="middle" fontSize="34" fill="var(--color-pep-safran)">
              €
            </text>
          </g>
          <circle
            cx="380"
            cy="44"
            r="30"
            fill="var(--color-terracotta)"
            stroke="var(--color-paper)"
            strokeWidth="5"
          />
          <text x="380" y="57" fill="var(--color-paper)" fontSize="38" textAnchor="middle">
            2
          </text>
          <text x="488" y="198" fill="var(--color-ink)" fontSize="38" textAnchor="middle">
            Rapport
          </text>
        </g>
        <g>
          <rect
            x="344"
            y="278"
            width="288"
            height="214"
            rx="28"
            fill="var(--color-paper)"
            stroke="var(--color-ink)"
            strokeWidth="5"
          />
          <g transform="translate(412 300)">
            <rect x="10" y="40" width="48" height="48" rx="10" fill="var(--color-terracotta)" />
            <rect x="94" y="40" width="48" height="48" rx="10" fill="var(--color-ink)" />
            <path d="M58 64h36" stroke="var(--color-ink)" strokeWidth="8" strokeLinecap="round" />
            <circle
              cx="76"
              cy="64"
              r="11"
              fill="var(--color-pep-safran)"
              stroke="var(--color-ink)"
              strokeWidth="5"
            />
            <path
              d="M34 104v14M118 104v14"
              stroke="var(--color-ink)"
              strokeWidth="6"
              strokeLinecap="round"
            />
          </g>
          <circle
            cx="380"
            cy="314"
            r="30"
            fill="var(--color-terracotta)"
            stroke="var(--color-paper)"
            strokeWidth="5"
          />
          <text x="380" y="327" fill="var(--color-paper)" fontSize="38" textAnchor="middle">
            3
          </text>
          <text x="488" y="468" fill="var(--color-ink)" fontSize="38" textAnchor="middle">
            Mise en place
          </text>
        </g>
        <g>
          <rect
            x="8"
            y="278"
            width="288"
            height="214"
            rx="28"
            fill="var(--color-pep-jaune-clair)"
            stroke="var(--color-ink)"
            strokeWidth="5"
          />
          <g transform="translate(76 300)">
            <path d="M14 118h124" stroke="var(--color-ink)" strokeWidth="6" strokeLinecap="round" />
            <path
              d="M26 98 62 64l26 20 44-56"
              fill="none"
              stroke="var(--color-terracotta)"
              strokeWidth="10"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="m108 24 24 4-4 24"
              fill="none"
              stroke="var(--color-terracotta)"
              strokeWidth="10"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
          <circle
            cx="44"
            cy="314"
            r="30"
            fill="var(--color-terracotta)"
            stroke="var(--color-paper)"
            strokeWidth="5"
          />
          <text x="44" y="327" fill="var(--color-paper)" fontSize="38" textAnchor="middle">
            4
          </text>
          <text x="152" y="468" fill="var(--color-ink)" fontSize="38" textAnchor="middle">
            Gains
          </text>
        </g>
      </g>
    </svg>
  );
}

/** Illustrations des quatre cartes « Les 4 temps » (maquette), dans l'ordre. */
export function Ill1() {
  return (
    <svg viewBox="0 0 480 300" aria-hidden="true" focusable="false">
      <rect width="480" height="300" fill="var(--color-terracotta-soft)" />
      <circle cx="120" cy="86" r="46" fill="var(--color-pep-safran)" />
      <path
        d="M120 22v-12M120 162v-12M56 86H44M196 86h-12M75 41l-9-9M165 131l9 9"
        stroke="var(--color-pep-safran)"
        strokeWidth="5"
        strokeLinecap="round"
        opacity=".8"
      />
      <rect
        x="190"
        y="104"
        width="190"
        height="150"
        rx="10"
        fill="var(--color-paper)"
        stroke="var(--color-ink)"
        strokeWidth="5"
      />
      <path d="M190 140h190" stroke="var(--color-ink)" strokeWidth="5" />
      <rect x="218" y="160" width="36" height="30" rx="6" fill="var(--color-terracotta)" />
      <rect x="274" y="160" width="36" height="30" rx="6" fill="var(--color-pep-safran)" />
      <rect x="330" y="160" width="36" height="30" rx="6" fill="var(--color-hm-corail-clair)" />
      <rect x="218" y="206" width="36" height="30" rx="6" fill="var(--color-terracotta-on-mocha)" />
      <rect
        x="274"
        y="206"
        width="92"
        height="30"
        rx="6"
        fill="var(--color-sand)"
        stroke="var(--color-ink)"
        strokeWidth="3"
      />
      <rect x="60" y="196" width="96" height="58" rx="12" fill="var(--color-ink)" />
      <path
        d="M80 218h56M80 234h34"
        stroke="var(--color-pep-safran)"
        strokeWidth="6"
        strokeLinecap="round"
      />
    </svg>
  );
}
export function Ill2() {
  return (
    <svg viewBox="0 0 480 300" aria-hidden="true" focusable="false">
      <rect width="480" height="300" fill="var(--color-terracotta-soft)" />
      <rect
        x="130"
        y="30"
        width="220"
        height="244"
        rx="14"
        fill="var(--color-paper)"
        stroke="var(--color-ink)"
        strokeWidth="5"
      />
      <path
        d="M160 66h110M160 90h70"
        stroke="var(--color-ink)"
        strokeWidth="7"
        strokeLinecap="round"
      />
      <rect x="164" y="174" width="34" height="56" rx="6" fill="var(--color-pep-safran)" />
      <rect x="214" y="150" width="34" height="80" rx="6" fill="var(--color-pep-braise)" />
      <rect x="264" y="118" width="34" height="112" rx="6" fill="var(--color-terracotta)" />
      <path d="M160 232h150" stroke="var(--color-ink)" strokeWidth="5" strokeLinecap="round" />
      <circle cx="350" cy="214" r="48" fill="var(--color-ink)" />
      <text
        x="350"
        y="232"
        textAnchor="middle"
        fontFamily="Manrope,system-ui,sans-serif"
        fontWeight="800"
        fontSize="52"
        fill="var(--color-pep-safran)"
      >
        €
      </text>
      <path
        d="m316 62 14 14 28-30"
        fill="none"
        stroke="var(--color-hm-corail-clair)"
        strokeWidth="9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
export function Ill3() {
  return (
    <svg viewBox="0 0 480 300" aria-hidden="true" focusable="false">
      <rect width="480" height="300" fill="var(--color-terracotta-soft)" />
      <rect
        x="40"
        y="110"
        width="110"
        height="80"
        rx="14"
        fill="var(--color-paper)"
        stroke="var(--color-ink)"
        strokeWidth="5"
      />
      <rect x="185" y="60" width="110" height="80" rx="14" fill="var(--color-terracotta)" />
      <rect
        x="185"
        y="170"
        width="110"
        height="80"
        rx="14"
        fill="var(--color-pep-safran)"
        stroke="var(--color-ink)"
        strokeWidth="5"
      />
      <rect x="330" y="110" width="110" height="80" rx="14" fill="var(--color-ink)" />
      <path
        d="M150 150h18v-50h17M150 150h18v60h17M295 100h17v50h18M295 210h17v-60h18"
        fill="none"
        stroke="var(--color-ink)"
        strokeWidth="6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        cx="168"
        cy="150"
        r="9"
        fill="var(--color-pep-safran)"
        stroke="var(--color-ink)"
        strokeWidth="4"
      />
      <circle
        cx="312"
        cy="150"
        r="9"
        fill="var(--color-pep-safran)"
        stroke="var(--color-ink)"
        strokeWidth="4"
      />
      <path
        d="m365 138 18 12-18 12"
        fill="none"
        stroke="var(--color-pep-safran)"
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M64 134h60M64 150h40M64 166h50"
        stroke="var(--color-ink)"
        strokeWidth="6"
        strokeLinecap="round"
      />
      <path
        d="M214 100h52M214 116h30"
        stroke="var(--color-paper)"
        strokeWidth="6"
        strokeLinecap="round"
      />
    </svg>
  );
}
export function Ill4() {
  return (
    <svg viewBox="0 0 480 300" aria-hidden="true" focusable="false">
      <rect width="480" height="300" fill="var(--color-terracotta-soft)" />
      <path
        d="M110 210a130 130 0 0 1 260 0"
        fill="none"
        stroke="var(--color-sand)"
        strokeWidth="34"
        strokeLinecap="round"
      />
      <path
        d="M110 210a130 130 0 0 1 150-128"
        fill="none"
        stroke="var(--color-hm-corail-clair)"
        strokeWidth="34"
        strokeLinecap="round"
      />
      <path
        d="M262 82a130 130 0 0 1 108 128"
        fill="none"
        stroke="var(--color-pep-safran)"
        strokeWidth="34"
        strokeLinecap="round"
        opacity=".0"
      />
      <path d="m240 210 56-70" stroke="var(--color-ink)" strokeWidth="10" strokeLinecap="round" />
      <circle cx="240" cy="210" r="18" fill="var(--color-ink)" />
      <rect
        x="90"
        y="236"
        width="300"
        height="34"
        rx="17"
        fill="var(--color-paper)"
        stroke="var(--color-ink)"
        strokeWidth="4"
      />
      <path
        d="M110 253h56M180 253h30"
        stroke="var(--color-terracotta)"
        strokeWidth="7"
        strokeLinecap="round"
      />
      <path
        d="m330 60 14 14 28-30"
        fill="none"
        stroke="var(--color-terracotta)"
        strokeWidth="9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export const ILLUSTRATIONS_TEMPS = [Ill1, Ill2, Ill3, Ill4] as const;

/** Espace de travail du Bras droit IA : briques posées et emplacements libres (maquette). */
export function VisuelBrasDroit() {
  return (
    <svg
      viewBox="0 0 520 340"
      role="img"
      aria-label="Un espace de travail avec des briques déjà posées et des emplacements libres où de nouveaux outils viendront s’ajouter."
      focusable="false"
    >
      <rect
        x="6"
        y="6"
        width="508"
        height="328"
        rx="30"
        fill="var(--color-paper)"
        stroke="var(--color-ink)"
        strokeWidth="5"
      />
      <path d="M6 64h508" stroke="var(--color-ink)" strokeWidth="5" />
      <circle cx="38" cy="35" r="8" fill="var(--color-terracotta)" />
      <circle cx="64" cy="35" r="8" fill="var(--color-pep-safran)" />
      <circle cx="90" cy="35" r="8" fill="var(--color-hm-corail-clair)" />
      <rect x="40" y="96" width="132" height="92" rx="16" fill="var(--color-terracotta)" />
      <rect x="194" y="96" width="132" height="92" rx="16" fill="var(--color-pep-safran)" />
      <rect x="348" y="96" width="132" height="92" rx="16" fill="var(--color-ink)" />
      <rect
        x="40"
        y="214"
        width="132"
        height="92"
        rx="16"
        fill="var(--color-terracotta-soft)"
        stroke="var(--color-ink)"
        strokeWidth="4"
      />
      <rect
        x="194"
        y="214"
        width="132"
        height="92"
        rx="16"
        fill="none"
        stroke="var(--color-terracotta)"
        strokeWidth="5"
        strokeDasharray="10 10"
      />
      <rect
        x="348"
        y="214"
        width="132"
        height="92"
        rx="16"
        fill="none"
        stroke="var(--color-terracotta)"
        strokeWidth="5"
        strokeDasharray="10 10"
      />
      <g stroke="var(--color-paper)" strokeWidth="7" strokeLinecap="round" fill="none">
        <path d="M64 128h60M64 148h36" />
      </g>
      <g stroke="var(--color-ink)" strokeWidth="7" strokeLinecap="round" fill="none">
        <path d="M218 128h60M218 148h36" />
      </g>
      <g stroke="var(--color-pep-safran)" strokeWidth="7" strokeLinecap="round" fill="none">
        <path d="M372 128h60M372 148h36" />
      </g>
      <g stroke="var(--color-ink)" strokeWidth="7" strokeLinecap="round" fill="none">
        <path d="M64 246h60M64 266h36" />
      </g>
      <g stroke="var(--color-terracotta)" strokeWidth="8" strokeLinecap="round">
        <path d="M260 244v32M244 260h32" />
        <path d="M414 244v32M398 260h32" />
      </g>
    </svg>
  );
}

/** Pied de production de la page (maquette) : transparence sur l'usage de l'IA, sans rien promettre de plus. */
export function PiedProduction({ iso, lisible }: { iso: string; lisible: string }) {
  return (
    <section className="band pg-prod" aria-label="Production de la page">
      <div className="in">
        <p>
          Rédigé par l’équipe Axion-IA.com avec l’aide d’une IA, sous la responsabilité de Williams
          Jullin, fondateur. Mis à jour le <time dateTime={iso}>{lisible}</time>.{" "}
          <Link href="/fr/equipe/williams" prefetch={false}>
            Qui est derrière
          </Link>
        </p>
      </div>
    </section>
  );
}
